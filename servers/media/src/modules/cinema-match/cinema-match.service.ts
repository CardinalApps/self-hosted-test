import * as fs from 'fs'
import * as path from 'path'
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { In, Repository } from 'typeorm'

import { CinemaMatchOverride } from './cinema-match-override.entity'
import { MatchOverrideTarget } from './enums'
import { PutMatchOverrideDto } from './dtos/PutMatchOverride.dto'
import { GetMatchOverridesDto } from './dtos/GetMatchOverrides.dto'
import { GetAppliedMatchOverridesDto } from './dtos/GetAppliedMatchOverrides.dto'
import {
  AppliedMatchOverridesResponse,
  MatchedItemResponse,
  MatchOverrideResponse,
  MatchOverrideResultResponse,
} from './dtos/MatchOverrideResponse.dto'

import { File } from '../indexing/entities/file.entity'
import { RunLog } from '../indexing/entities/run-log.entity'
import { IndexingStates, RunLogEvent } from '../indexing/enums'
import { CinemaIndexNote } from '../indexing/types'
import { IndexingService } from '../indexing/indexing.service'
import { CinemaIndexingService, CinemaReresolveResult } from '../indexing/media/cinema/indexing.cinema.service'
import { isPlausibleYear } from '../indexing/media/cinema/movie-folder-structure'
import { CinemaVideo } from '../cinema/cinema-video.entity'
import { User } from '../user/user.entity'

import { getMediaDirs } from '../../utils/env'
import { MediaType } from '../../utils/media'

// The run log events that describe a file's name, which a correction supersedes
const NAME_NOTE_EVENTS = [RunLogEvent.FILE_UNSORTED, RunLogEvent.CINEMA_NAME_MISMATCH, RunLogEvent.CINEMA_NAME_SUSPECT]

const SEPARATORS = path.sep === '/' ? /\/+/ : /[\\/]+/

/**
 * Corrections to what the Cinema indexer made of a file or a show folder. Each one is stored as a match override and
 * applied at once to every indexed file it covers.
 */
@Injectable()
export class CinemaMatchService {
  // Corrections run one at a time, so two of them never re-resolve the same file at once
  private corrections: Promise<unknown> = Promise.resolve()

  constructor(
    @InjectRepository(CinemaMatchOverride)
    private overrideRepository: Repository<CinemaMatchOverride>,
    @InjectRepository(File)
    private fileRepository: Repository<File>,
    @InjectRepository(RunLog)
    private runLogRepository: Repository<RunLog>,
    @InjectRepository(CinemaVideo)
    private cinemaVideoRepository: Repository<CinemaVideo>,
    private readonly indexingService: IndexingService,
    private readonly cinemaIndexingService: CinemaIndexingService,
  ) {}

  /**
   * Lists overrides, optionally of one media type, one target, and below one path.
   */
  async list(query: GetMatchOverridesDto): Promise<[MatchOverrideResponse[], number]> {
    const builder = this.overrideRepository.createQueryBuilder('override')

    if (query.mediaType) {
      builder.andWhere('override.mediaType = :mediaType', { mediaType: query.mediaType })
    }

    if (query.target) {
      builder.andWhere('override.target = :target', { target: query.target })
    }

    if (query.pathPrefix) {
      builder.andWhere('substr(override.path, 1, length(CAST(:prefix AS TEXT))) = :prefix', { prefix: query.pathPrefix })
    }

    const [overrides, count] = await builder
      .orderBy('override.mediaType', 'ASC')
      .addOrderBy('override.path', 'ASC')
      .take(query.take)
      .skip(query.skip)
      .getManyAndCount()

    return [overrides.map(toResponse), count]
  }

  /**
   * The overrides that apply to a file or folder: its own, then those of the folders above it.
   */
  async applied(query: GetAppliedMatchOverridesDto): Promise<AppliedMatchOverridesResponse> {
    const relativePath = normalizeRelativePath(query.path)
    const ancestors = folderAncestors(relativePath)

    const overrides = await this.overrideRepository.find({
      where: [
        { mediaType: query.mediaType, path: relativePath },
        ...(ancestors.length ? [{ mediaType: query.mediaType, path: In(ancestors), target: MatchOverrideTarget.FOLDER }] : []),
      ],
    })

    const depth = (override: CinemaMatchOverride) => override.path.split(path.sep).length

    return { overrides: overrides.sort((a, b) => depth(b) - depth(a)).map(toResponse) }
  }

  /**
   * Creates the override for a path, or replaces the one it has, and re-resolves every file it covers.
   */
  async put(dto: PutMatchOverrideDto, user: User): Promise<MatchOverrideResultResponse> {
    return this.oneAtATime(async () => {
      this.assertIdle()
      this.validateIdentity(dto)

      const relativePath = normalizeRelativePath(dto.path)
      const files = await this.filesCoveredBy(dto.mediaType, dto.target, relativePath, true)

      const existing = await this.overrideRepository.findOne({ where: { mediaType: dto.mediaType, path: relativePath } })

      const saved = await this.overrideRepository.save({
        ...(existing && { id: existing.id }),
        mediaType: dto.mediaType,
        target: dto.target,
        path: relativePath,
        title: dto.movie?.title ?? null,
        year: dto.movie?.year ?? null,
        edition: dto.movie?.edition || null,
        showTitle: dto.show?.title ?? null,
        showYear: dto.show?.year ?? null,
        season: dto.episode?.season ?? null,
        episode: dto.episode?.episode ?? null,
        endEpisode: dto.episode?.endEpisode ?? null,
        imdbId: dto.ids?.imdb ?? null,
        tmdbId: dto.ids?.tmdb ?? null,
        tvdbId: dto.ids?.tvdb ?? null,
        createdBy: user?.userId ?? null,
      } as Partial<CinemaMatchOverride>)

      const override = await this.overrideRepository.findOne({ where: { id: saved.id } })

      return { override: toResponse(override), items: await this.reresolve(files) }
    })
  }

  /**
   * Deletes an override, which gives every file it covered back the identity its names give it.
   */
  async delete(matchOverrideId: string): Promise<MatchOverrideResultResponse> {
    return this.oneAtATime(async () => {
      this.assertIdle()

      const override = await this.overrideRepository.findOne({ where: { matchOverrideId } })

      if (!override) {
        throw new NotFoundException('There is no match override with that id.')
      }

      const files = await this.filesCoveredBy(override.mediaType as MediaType, override.target, override.path, false)

      await this.overrideRepository.delete({ id: override.id })

      return { override: toResponse(override), items: await this.reresolve(files) }
    })
  }

  private async oneAtATime<T>(work: () => Promise<T>): Promise<T> {
    const next = this.corrections.then(work, work)
    this.corrections = next.catch(() => undefined)
    return next
  }

  /**
   * Corrections write the same rows a run does, through the same pipeline, so they wait for the run to end.
   */
  private assertIdle(): void {
    if (this.indexingService.getCurrentState() !== IndexingStates.IDLE) {
      throw new ConflictException('Matches cannot be corrected while indexing is running or paused.')
    }
  }

  /**
   * The identity has to fit what the override names: a movie for a movie file, an episode and or a show for a TV
   * file, and a show for a TV folder.
   */
  private validateIdentity(dto: PutMatchOverrideDto): void {
    const fail = (message: string) => {
      throw new BadRequestException(message)
    }

    if (dto.mediaType === MediaType.MOVIES) {
      if (dto.target !== MatchOverrideTarget.FILE) fail('A movie override names a file.')
      if (!dto.movie) fail('A movie override needs a movie.')
      if (dto.show || dto.episode) fail('A movie override cannot name a show or an episode.')
    } else {
      if (dto.movie) fail('A TV override cannot name a movie.')
      if (dto.target === MatchOverrideTarget.FOLDER && !dto.show) fail('A folder override needs a show.')
      if (dto.target === MatchOverrideTarget.FOLDER && dto.episode) fail('A folder override cannot name an episode.')
      if (dto.target === MatchOverrideTarget.FILE && !dto.show && !dto.episode) fail('A TV file override needs a show, an episode, or both.')
      if (dto.ids && !dto.show) fail('Ids belong to a show, so the override needs one.')
    }

    for (const year of [dto.movie?.year, dto.show?.year]) {
      if (year !== undefined && year !== null && !isPlausibleYear(year)) fail(`${year} is not a plausible year.`)
    }

    if (dto.episode?.endEpisode !== undefined && dto.episode.endEpisode < dto.episode.episode) {
      fail('The end episode comes before the episode.')
    }
  }

  /**
   * The live indexed files an override covers. Creating one also checks the path is really in the library.
   */
  private async filesCoveredBy(mediaType: MediaType, target: MatchOverrideTarget, relativePath: string, mustExist: boolean): Promise<File[]> {
    if (target === MatchOverrideTarget.FILE) {
      const file = await this.fileRepository.findOne({ where: { mediaType, relativePath } })

      if (!file && mustExist) {
        throw new NotFoundException('That file is not in the index.')
      }

      return file ? [file] : []
    }

    if (mustExist) {
      const root = mediaType === MediaType.MOVIES ? getMediaDirs().movies : getMediaDirs().tv
      const stats = root ? await fs.promises.stat(path.join(root, relativePath)).catch(() => null) : null

      if (!stats?.isDirectory()) {
        throw new NotFoundException('That folder is not in the library.')
      }
    }

    return this.fileRepository
      .createQueryBuilder('file')
      .where('file.mediaType = :mediaType', { mediaType })
      .andWhere('substr(file.relativePath, 1, length(CAST(:prefix AS TEXT))) = :prefix', { prefix: relativePath + path.sep })
      .orderBy('file.relativePath', 'ASC')
      .getMany()
  }

  /**
   * Re-resolves the files, refreshes the notes of those that changed, and describes what each one is now.
   */
  private async reresolve(files: File[]): Promise<MatchedItemResponse[]> {
    const results = await this.cinemaIndexingService.reresolveFiles(files)

    for (const result of results) {
      if (result.changed) {
        await this.refreshNotes(result.file, result.notes)
      }
    }

    return Promise.all(results.map((result) => this.describe(result)))
  }

  /**
   * A file's name notes live in the run log, written by the run that indexed it. A correction replaces them with
   * what the indexer says now, in the latest run that logged the file.
   */
  private async refreshNotes(file: File, notes: CinemaIndexNote[]): Promise<void> {
    const where = { filePath: file.relativePath, mediaType: file.mediaType }

    const stale = await this.runLogRepository.find({ where: { ...where, event: In(NAME_NOTE_EVENTS) } })

    if (stale.length) {
      await this.runLogRepository.softDelete(stale.map((row) => row.id))
    }

    if (!notes.length) {
      return
    }

    const latest = await this.runLogRepository.findOne({ where, relations: { run: true }, order: { id: 'DESC' }, withDeleted: true })

    if (!latest?.run) {
      return
    }

    await this.runLogRepository.save(notes.map((note) => ({
      ...where,
      run: latest.run,
      event: note.event,
      details: { reason: note.reason },
    })))
  }

  /**
   * What one file is in the library now.
   */
  private async describe(result: CinemaReresolveResult): Promise<MatchedItemResponse> {
    const { file } = result

    const link = await this.cinemaVideoRepository.findOne({
      where: { video: { file: { id: file.id } } },
      relations: { movie: true, episode: { season: { show: true } }, season: { show: true }, show: true },
    })

    const notes = await this.runLogRepository.find({
      where: { filePath: file.relativePath, mediaType: file.mediaType, event: In(NAME_NOTE_EVENTS) },
      order: { id: 'ASC' },
    })

    const season = link?.episode?.season ?? link?.season ?? null
    const show = season?.show ?? link?.show ?? null

    return {
      fileId: file.fileId,
      path: file.relativePath,
      role: link?.role ?? null,
      movie: link?.movie ? { movieId: link.movie.movieId, title: link.movie.title, year: link.movie.year ?? null } : null,
      show: show ? { tvShowId: show.tvShowId, title: show.title, year: show.year ?? null } : null,
      season: season?.number ?? null,
      episode: link?.episode
        ? { tvEpisodeId: link.episode.tvEpisodeId, number: link.episode.number, endNumber: link.episode.endNumber ?? null, title: link.episode.title }
        : null,
      edition: link?.edition ?? null,
      extraType: link?.extraType ?? null,
      extraTitle: link?.extraTitle ?? null,
      notes: notes.map((note) => ({ event: note.event, reason: String(note.details?.reason ?? '') })),
      error: result.error ?? null,
    }
  }
}

/**
 * A path relative to the movies or TV folder, in the form File.relativePath has: a leading separator, none trailing.
 */
function normalizeRelativePath(input: string): string {
  const segments = input.split(SEPARATORS).filter(Boolean)

  if (!segments.length || segments.some((segment) => segment === '..' || segment === '.')) {
    throw new BadRequestException('The path must name a file or folder inside the library.')
  }

  return path.sep + segments.join(path.sep)
}

/**
 * The folders above a path, deepest first, without the library root.
 */
function folderAncestors(relativePath: string): string[] {
  const ancestors: string[] = []
  let folder = path.dirname(relativePath)

  while (folder !== path.sep && folder !== '.') {
    ancestors.push(folder)
    folder = path.dirname(folder)
  }

  return ancestors
}

function toResponse(override: CinemaMatchOverride): MatchOverrideResponse {
  return {
    matchOverrideId: override.matchOverrideId,
    mediaType: override.mediaType,
    target: override.target,
    path: override.path,
    movie: override.title ? { title: override.title, year: override.year ?? null, edition: override.edition ?? null } : null,
    show: override.showTitle ? { title: override.showTitle, year: override.showYear ?? null } : null,
    episode: override.season !== null && override.season !== undefined && override.episode !== null && override.episode !== undefined
      ? { season: override.season, episode: override.episode, endEpisode: override.endEpisode ?? null }
      : null,
    ids: { imdb: override.imdbId ?? null, tmdb: override.tmdbId ?? null, tvdb: override.tvdbId ?? null },
    createdBy: override.createdBy ?? null,
    createdAt: override.createdAt,
    updatedAt: override.updatedAt,
  }
}
