import * as fs from 'fs'
import * as path from 'path'
import { Injectable, Logger, Scope } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { DeepPartial, ObjectLiteral, Repository, SelectQueryBuilder } from 'typeorm'
import { v4 as uuid } from 'uuid'

import { Job } from '../job.entity'
import { JobTask } from '../job-task.entity'

import { ThumbnailService, unrenderableImageReason } from '../../thumbnail/thumbnail.service'
import { CreatedThumbnails, CreateThumbnailsOptions } from '../../thumbnail/types'
import { VideoProbeService } from '../../video/video-probe.service'
import { CinemaArtwork } from '../../cinema/cinema-artwork.entity'
import { CinemaArtworkSelection } from '../../cinema/cinema-artwork-selection.entity'
import { KindsByOwnerType, SizesByKind, outputFor } from '../../cinema/artwork-layout'
import { CinemaVideo } from '../../cinema/cinema-video.entity'
import { CinemaArtworkKind, CinemaArtworkOwnerType, CinemaArtworkSource, CinemaVideoRole } from '../../cinema/enums'
import { Movie } from '../../movie/movie.entity'
import { TvShow } from '../../tv/tv-show.entity'
import { TvSeason } from '../../tv/tv-season.entity'
import { TvEpisode } from '../../tv/tv-episode.entity'

import { JobTaskStatus, JobTaskType } from '../enums'
import { JobProcessor } from '../types'

import { log, LogModule, LogLevel } from '../../../utils/logging'
import { getAppDir } from '../../../utils/env'

/**
 * The image file types an artwork sidecar may be written in.
 */
export const ArtworkImageExtensions = ['jpg', 'jpeg', 'png', 'webp'] as const

/*
 * The sidecar file stems that name each kind, in the order they are preferred. The canonical
 * name wins; the aliases exist because libraries organized by other software already have
 * them, and honouring them costs nothing.
 */
const FolderArtworkStems: Partial<Record<CinemaArtworkKind, string[]>> = {
  [CinemaArtworkKind.POSTER]: ['poster', 'folder', 'cover'],
  [CinemaArtworkKind.BACKDROP]: ['backdrop', 'fanart'],
  [CinemaArtworkKind.LOGO]: ['logo', 'clearlogo'],
  [CinemaArtworkKind.CLEARART]: ['clearart'],
}

/*
 * What follows a movie's video file name in the names of its own artwork, in the order they are
 * preferred. A bare `<stem>.jpg` is Kodi's older poster name.
 */
const VideoArtworkSuffixes: Partial<Record<CinemaArtworkKind, string[]>> = {
  [CinemaArtworkKind.POSTER]: ['-poster', ''],
  [CinemaArtworkKind.BACKDROP]: ['-fanart', '.fanart'],
  [CinemaArtworkKind.LOGO]: ['-logo', '-clearlogo'],
  [CinemaArtworkKind.CLEARART]: ['-clearart'],
}

// The Matroska attachment conventions: a portrait cover and a landscape one.
const MatroskaPosterStems = ['cover', 'small_cover']
const MatroskaBackdropStems = ['cover_land', 'small_cover_land']

export type ArtworkOwnerRef = {
  type: CinemaArtworkOwnerType,
  id: string,
}

type ArtworkCandidate = {
  kind: CinemaArtworkKind,
  source: CinemaArtworkSource,
  sourcePath: string,
  absoluteFilePath?: string,
  buffer?: Buffer,
}

/*
 * Where one owner's artwork can be read from: the folder the owner's files live in (absent for
 * a loose movie file, and withheld from a folder that holds more than one movie) and the video
 * file whose container may carry an embedded cover.
 */
type ArtworkLocation = {
  folder?: string,
  videoPath?: string,
  fileStem?: string,
}

/**
 * Splits a file name into its lower-cased stem and extension.
 */
export function splitFileName(fileName: string): { stem: string, extension: string } {
  const extension = path.extname(fileName).slice(1).toLowerCase()
  const stem = path.basename(fileName, path.extname(fileName)).toLowerCase()

  return { stem, extension }
}

/**
 * Finds the folder-level sidecar for one kind, honouring the naming conventions in order.
 */
export function findFolderArtwork(entries: string[], kind: CinemaArtworkKind): string | undefined {
  const stems = FolderArtworkStems[kind]

  if (!stems) {
    return undefined
  }

  for (const wanted of stems) {
    for (const extension of ArtworkImageExtensions) {
      const match = entries.find((entry) => {
        const parts = splitFileName(entry)
        return parts.stem === wanted && parts.extension === extension
      })

      if (match) {
        return match
      }
    }
  }

  return undefined
}

/**
 * Finds a movie's artwork named after its video file, the way Kodi and
 * tinyMediaManager write it.
 */
export function findVideoArtwork(entries: string[], fileStem: string, kind: CinemaArtworkKind): string | undefined {
  const suffixes = VideoArtworkSuffixes[kind]
  return suffixes ? findStemArtwork(entries, fileStem, suffixes) : undefined
}

/**
 * Finds an episode's still beside it: `<stem>.jpg`, then `<stem>-thumb.*`.
 */
export function findEpisodeStill(entries: string[], fileStem: string): string | undefined {
  return findStemArtwork(entries, fileStem, ['', '-thumb'])
}

/**
 * The first image named `<stem><suffix>`, trying the suffixes in order.
 */
function findStemArtwork(entries: string[], fileStem: string, suffixes: string[]): string | undefined {
  const wanted = fileStem.toLowerCase()

  for (const suffix of suffixes) {
    for (const extension of ArtworkImageExtensions) {
      const match = entries.find((entry) => {
        const parts = splitFileName(entry)
        return parts.stem === `${wanted}${suffix}` && parts.extension === extension
      })

      if (match) {
        return match
      }
    }
  }

  return undefined
}

/**
 * The media directory a file was indexed under, recovered from the two paths it stores.
 */
export function mediaDirOf(absolutePath: string, relativePath: string): string {
  if (!relativePath || !absolutePath.endsWith(relativePath)) {
    return ''
  }

  return absolutePath.slice(0, absolutePath.length - relativePath.length)
}

/**
 * The cinema_artwork_thumbnails job finds posters, backdrops and episode stills and renders
 * them into the sizes Cardinal Cinema displays.
 */
@Injectable({ scope: Scope.TRANSIENT })
export class CinemaArtworkThumbnailsJobService implements JobProcessor {
  constructor(
    @InjectRepository(JobTask)
    private jobTaskRepository: Repository<JobTask>,
    @InjectRepository(CinemaArtwork)
    private cinemaArtworkRepository: Repository<CinemaArtwork>,
    @InjectRepository(CinemaArtworkSelection)
    private cinemaArtworkSelectionRepository: Repository<CinemaArtworkSelection>,
    @InjectRepository(CinemaVideo)
    private cinemaVideoRepository: Repository<CinemaVideo>,
    @InjectRepository(Movie)
    private movieRepository: Repository<Movie>,
    @InjectRepository(TvShow)
    private tvShowRepository: Repository<TvShow>,
    @InjectRepository(TvSeason)
    private tvSeasonRepository: Repository<TvSeason>,
    @InjectRepository(TvEpisode)
    private tvEpisodeRepository: Repository<TvEpisode>,
    private readonly thumbnailService: ThumbnailService,
    private readonly videoProbeService: VideoProbeService,
  ) {}

  /*
   * Owners are handed out lowest row id first, and this run never looks below the high-water
   * mark again. Without it an owner that turns out to have no artwork — or only some of the
   * kinds it could have — still reads as remaining work to every later query, and the run
   * hands it out forever because it never gains the rows that would settle it.
   */
  private readonly cursors: Record<CinemaArtworkOwnerType, number> = {
    [CinemaArtworkOwnerType.MOVIE]: 0,
    [CinemaArtworkOwnerType.SHOW]: 0,
    [CinemaArtworkOwnerType.SEASON]: 0,
    [CinemaArtworkOwnerType.EPISODE]: 0,
  }

  // Owners this run proved have no artwork anywhere, reported once at the end
  private readonly ownersWithoutArtwork = new Set<string>()

  // One readdir per folder per run; a season folder is asked about once per episode otherwise
  private readonly folderEntries = new Map<string, string[]>()

  // One header probe per video file per run, for the same reason
  private readonly embeddedArtwork = new Map<string, { data: Buffer, mime: string, name?: string }[]>()

  /**
   * How many rows a fully covered owner of this type has.
   */
  private expectedRowCount(ownerType: CinemaArtworkOwnerType): number {
    return KindsByOwnerType[ownerType]
      .reduce((total, kind) => total + Object.keys(SizesByKind[kind] ?? {}).length, 0)
  }

  /**
   * Owners of one type that are missing at least one rendered size, above this run's cursor. Provider
   * artwork doesn't count, so a local file that appears later still replaces it.
   */
  private incompleteOwnersQuery<T extends ObjectLiteral>(
    repository: Repository<T>,
    ownerType: CinemaArtworkOwnerType,
    publicIdColumn: string,
  ): SelectQueryBuilder<T> {
    const alias = 'owner'

    return repository
      .createQueryBuilder(alias)
      .leftJoin(
        CinemaArtwork,
        'artwork',
        `artwork.ownerType = :ownerType AND artwork.ownerId = ${alias}.${publicIdColumn} AND artwork.deletedAt IS NULL AND artwork.source != :providerSource`,
        { ownerType, providerSource: CinemaArtworkSource.PROVIDER },
      )
      .where(`${alias}.id > :cursor`, { cursor: this.cursors[ownerType] })
      .select(`${alias}.id`, 'id')
      .addSelect(`${alias}.${publicIdColumn}`, 'publicId')
      .groupBy(`${alias}.id`)
      .addGroupBy(`${alias}.${publicIdColumn}`)
      .having('COUNT(artwork.id) < :expected', { expected: this.expectedRowCount(ownerType) })
      .orderBy(`${alias}.id`, 'ASC')
  }

  /**
   * Every owner type, in the order the run works through them.
   */
  private ownerQueries(): { ownerType: CinemaArtworkOwnerType, query: () => SelectQueryBuilder<ObjectLiteral> }[] {
    return [
      { ownerType: CinemaArtworkOwnerType.MOVIE, query: () => this.incompleteOwnersQuery(this.movieRepository, CinemaArtworkOwnerType.MOVIE, 'movieId') },
      { ownerType: CinemaArtworkOwnerType.SHOW, query: () => this.incompleteOwnersQuery(this.tvShowRepository, CinemaArtworkOwnerType.SHOW, 'tvShowId') },
      { ownerType: CinemaArtworkOwnerType.SEASON, query: () => this.incompleteOwnersQuery(this.tvSeasonRepository, CinemaArtworkOwnerType.SEASON, 'tvSeasonId') },
      { ownerType: CinemaArtworkOwnerType.EPISODE, query: () => this.incompleteOwnersQuery(this.tvEpisodeRepository, CinemaArtworkOwnerType.EPISODE, 'tvEpisodeId') },
    ]
  }

  /**
   * How many owners are still missing artwork this run has not handed out yet.
   *
   * The `exclude` list the queue passes is the numeric row ids of failed tasks, which this job's
   * composite targets can never be; a failed owner is already behind the cursor instead.
   */
  async countWork(): Promise<number> {
    let total = 0

    for (const { query } of this.ownerQueries()) {
      total += (await query().getRawMany()).length
    }

    return total
  }

  /**
   * Get a batch of owners that need artwork, as `<ownerType>:<public id>` targets.
   */
  async getWork(exclude: number[], batchSize: number): Promise<string[]> {
    const targets: string[] = []

    for (const { ownerType, query } of this.ownerQueries()) {
      if (targets.length >= batchSize) {
        break
      }

      const rows = await query()
        .limit(batchSize - targets.length)
        .getRawMany<{ id: number, publicId: string }>()

      for (const row of rows) {
        targets.push(`${ownerType}:${row.publicId}`)
        this.cursors[ownerType] = Math.max(this.cursors[ownerType], Number(row.id))
      }
    }

    return targets
  }

  /**
   * Find, render and record the artwork of a single owner.
   */
  async executeTask(task: JobTask): Promise<JobTask> {
    const owner = this.parseTarget(task.target)

    await this.jobTaskRepository.update({ id: task.id }, {
      type: JobTaskType.CREATE_CINEMA_ARTWORK_THUMBNAIL,
      status: JobTaskStatus.RUNNING,
    } as Partial<JobTask>)

    if (!owner) {
      return await this._taskEnd(task, JobTaskStatus.ERRORED, {
        errorMessage: `Unrecognized artwork target "${task.target}".`,
      })
    }

    const rows = await this.cinemaArtworkRepository.find({
      where: { ownerType: owner.type, ownerId: owner.id },
    })
    const existing = rows.filter((row) => row.source !== CinemaArtworkSource.PROVIDER)
    const providerRows = rows.filter((row) => row.source === CinemaArtworkSource.PROVIDER)

    // A kind someone picked stays as picked
    const picked = new Set((await this.cinemaArtworkSelectionRepository.find({
      where: { ownerType: owner.type, ownerId: owner.id },
    })).map((selection) => selection.kind))

    const kinds = KindsByOwnerType[owner.type].filter((kind) => {
      if (picked.has(kind)) {
        return false
      }

      const sizes = Object.keys(SizesByKind[kind] ?? {})
      const have = new Set(existing.filter((row) => row.kind === kind).map((row) => row.size))

      return sizes.some((size) => !have.has(size))
    })

    if (!kinds.length) {
      return await this._taskEnd(task, JobTaskStatus.COMPLETED)
    }

    const location = await this.locate(owner)
    const rejected: string[] = []
    const candidates = await this.findArtwork(owner, kinds, location, rejected)

    // An owner with artwork of some kind is not without artwork; most titles have no logo or clearart file
    if (!candidates.length) {
      return rows.length
        ? await this._taskEnd(task, JobTaskStatus.COMPLETED)
        : await this._noArtwork(task, owner, rejected)
    }

    const created: DeepPartial<CinemaArtwork>[] = []

    for (const candidate of candidates) {
      const have = new Set(existing.filter((row) => row.kind === candidate.kind).map((row) => row.size))
      const sizesToCreate = Object.fromEntries(
        Object.entries(SizesByKind[candidate.kind] ?? {}).filter(([size]) => !have.has(size)),
      )

      if (!Object.keys(sizesToCreate).length) {
        continue
      }

      const result = await this.render(owner, candidate, sizesToCreate)

      if (result.status !== 'success' || !Object.keys(result.files ?? {}).length) {
        return await this._taskEnd(task, JobTaskStatus.ERRORED, {
          errorMessage: `Error while creating ${candidate.kind} thumbnails.`,
        })
      }

      for (const [size, thumbnail] of Object.entries(result.files)) {
        if (!thumbnail?.relativeSrc) {
          continue
        }

        created.push({
          artworkId: uuid(),
          ownerType: owner.type,
          ownerId: owner.id,
          kind: candidate.kind,
          source: candidate.source,
          sourcePath: candidate.sourcePath,
          size,
          relativeSrc: thumbnail.relativeSrc,
          width: thumbnail.width,
          height: thumbnail.height,
          bytes: thumbnail.size,
          format: thumbnail.format,
        })
      }
    }

    if (!created.length) {
      return rows.length
        ? await this._taskEnd(task, JobTaskStatus.COMPLETED)
        : await this._noArtwork(task, owner, rejected)
    }

    const replaced = providerRows.filter((row) => candidates.some((candidate) => candidate.kind === row.kind))
    if (replaced.length) {
      await this.cinemaArtworkRepository.remove(replaced)
      await Promise.all(replaced.map((row) => fs.promises.rm(getAppDir(row.relativeSrc), { force: true })))
    }

    await this.cinemaArtworkRepository.save(created)

    return await this._taskEnd(task, JobTaskStatus.COMPLETED, {
      results: {
        message: `Created ${created.length} artwork thumbnail(s).`,
      },
    })
  }

  /**
   * Renders one artwork source into the thumbnail cache the photo and album art jobs share.
   */
  private async render(
    owner: ArtworkOwnerRef,
    candidate: ArtworkCandidate,
    sizes: Record<string, [number | null, number | null]>,
  ): Promise<CreatedThumbnails> {
    if (candidate.absoluteFilePath) {
      return await this.thumbnailService.createThumbnails({
        absoluteFilePath: candidate.absoluteFilePath,
        sizes,
        withoutEnlargement: true,
        ...outputFor(candidate.kind),
      } as CreateThumbnailsOptions)
    }

    return await this.thumbnailService.createThumbnails({
      buffer: candidate.buffer,
      fileName: `${owner.type}_${candidate.kind}_${uuid()}.jpeg`,
      fileExtension: 'jpeg',
      sizes,
      withoutEnlargement: true,
      ...outputFor(candidate.kind),
    } as CreateThumbnailsOptions)
  }

  /**
   * Turns a `<ownerType>:<public id>` target back into an owner reference.
   */
  private parseTarget(target: string): ArtworkOwnerRef | null {
    const separator = (target ?? '').indexOf(':')

    if (separator < 1) {
      return null
    }

    const type = target.slice(0, separator) as CinemaArtworkOwnerType
    const id = target.slice(separator + 1)

    if (!id || !Object.values(CinemaArtworkOwnerType).includes(type)) {
      return null
    }

    return { type, id }
  }

  /**
   * Where on disk this owner's artwork could be, resolved from the folders the indexer stored.
   */
  private async locate(owner: ArtworkOwnerRef): Promise<ArtworkLocation> {
    const link = await this.anchorVideo(owner)

    if (!link?.video?.file?.absolutePath) {
      return {}
    }

    const absolutePath = link.video.file.absolutePath
    const mediaDir = mediaDirOf(absolutePath, link.video.file.relativePath)

    switch (owner.type) {
      case CinemaArtworkOwnerType.MOVIE: {
        const fileStem = path.basename(absolutePath, path.extname(absolutePath))

        if (!link.itemFolder) {
          return { videoPath: absolutePath, fileStem }
        }

        const folder = path.dirname(absolutePath)
        const alone = await this.folderHoldsOneMovie(link.itemFolder, folder)

        return { folder: alone ? folder : undefined, videoPath: absolutePath, fileStem }
      }

      case CinemaArtworkOwnerType.SHOW:
        return { folder: link.showFolder && mediaDir ? path.join(mediaDir, link.showFolder) : undefined }

      case CinemaArtworkOwnerType.SEASON:
        return { folder: link.seasonFolder && mediaDir ? path.join(mediaDir, link.seasonFolder) : undefined }

      default:
        return {
          folder: path.dirname(absolutePath),
          videoPath: absolutePath,
          fileStem: path.basename(absolutePath, path.extname(absolutePath)),
        }
    }
  }

  /**
   * The link row whose file locates this owner: its own feature video, or any video underneath it.
   */
  private async anchorVideo(owner: ArtworkOwnerRef): Promise<CinemaVideo | null> {
    const qb = this.cinemaVideoRepository
      .createQueryBuilder('cv')
      .innerJoinAndSelect('cv.video', 'video')
      .innerJoinAndSelect('video.file', 'file')
      .orderBy('cv.sortKey', 'ASC')

    switch (owner.type) {
      case CinemaArtworkOwnerType.MOVIE:
        qb.innerJoin('cv.movie', 'movie')
          .where('movie.movieId = :id', { id: owner.id })
          .andWhere('cv.role = :role', { role: CinemaVideoRole.FEATURE })
        break

      case CinemaArtworkOwnerType.EPISODE:
        qb.innerJoin('cv.episode', 'episode')
          .where('episode.tvEpisodeId = :id', { id: owner.id })
          .andWhere('cv.role = :role', { role: CinemaVideoRole.FEATURE })
        break

      case CinemaArtworkOwnerType.SEASON:
        qb.leftJoin('cv.episode', 'episode')
          .leftJoin('episode.season', 'episodeSeason')
          .leftJoin('cv.season', 'season')
          .where('(episodeSeason.tvSeasonId = :id OR season.tvSeasonId = :id)', { id: owner.id })
          .andWhere('cv.seasonFolder IS NOT NULL')
        break

      case CinemaArtworkOwnerType.SHOW:
        qb.leftJoin('cv.episode', 'episode')
          .leftJoin('episode.season', 'episodeSeason')
          .leftJoin('episodeSeason.show', 'episodeShow')
          .leftJoin('cv.show', 'show')
          .where('(episodeShow.tvShowId = :id OR show.tvShowId = :id)', { id: owner.id })
          .andWhere('cv.showFolder IS NOT NULL')
        break
    }

    return await qb.getOne()
  }

  /*
   * A folder holding two movies is a grouping folder, and its poster.jpg belongs to neither of
   * them. Neither half of the question can be answered from the relative folder alone: the
   * movie whose name disagrees with the folder it sits in has no itemFolder at all, and the
   * same relative path can exist under two media directories. So the candidates are the
   * movies that claim this folder plus every movie that claims none, compared by where their
   * files actually are.
   */
  private async folderHoldsOneMovie(itemFolder: string, absoluteFolder: string): Promise<boolean> {
    const links = await this.cinemaVideoRepository
      .createQueryBuilder('cv')
      .innerJoinAndSelect('cv.video', 'video')
      .innerJoinAndSelect('video.file', 'file')
      .innerJoinAndSelect('cv.movie', 'movie')
      .where('(cv.itemFolder = :itemFolder OR cv.itemFolder IS NULL)', { itemFolder })
      .andWhere('cv.role = :role', { role: CinemaVideoRole.FEATURE })
      .getMany()

    const movieIds = new Set(
      links
        .filter((link) => path.dirname(link.video?.file?.absolutePath ?? '') === absoluteFolder)
        .map((link) => link.movie?.id),
    )

    return movieIds.size === 1
  }

  /**
   * The best source for each kind still missing: the file system first, then the container.
   * A source that is not an image sharp can render is passed over, and why goes in `rejected`.
   */
  private async findArtwork(
    owner: ArtworkOwnerRef,
    kinds: CinemaArtworkKind[],
    location: ArtworkLocation,
    rejected: string[],
  ): Promise<ArtworkCandidate[]> {
    const candidates: ArtworkCandidate[] = []
    const folder = location.folder
    const entries = folder ? await this.readFolder(folder) : []

    // A movie's own artwork names its file, so it is never ambiguous, even beside other movies
    const videoFolder = owner.type === CinemaArtworkOwnerType.MOVIE && location.videoPath && location.fileStem
      ? path.dirname(location.videoPath)
      : undefined
    const videoFolderEntries = videoFolder ? await this.readFolder(videoFolder) : []

    for (const kind of kinds) {
      let found: string | undefined

      if (kind === CinemaArtworkKind.STILL) {
        found = folder && location.fileStem ? this.inFolder(folder, findEpisodeStill(entries, location.fileStem)) : undefined
      } else {
        found = (folder ? this.inFolder(folder, findFolderArtwork(entries, kind)) : undefined)
          ?? (videoFolder ? this.inFolder(videoFolder, findVideoArtwork(videoFolderEntries, location.fileStem, kind)) : undefined)
      }

      if (found && await this.isRenderable(found, path.basename(found), rejected)) {
        candidates.push({
          kind,
          source: CinemaArtworkSource.SIDECAR,
          sourcePath: found,
          absoluteFilePath: found,
        })
      }
    }

    const missing = kinds.filter((kind) => !candidates.some((candidate) => candidate.kind === kind))

    /*
     * Embedded covers only answer for an owner that is one video file. A show's or a season's
     * cover would have to be borrowed from an arbitrary episode, which is a guess, not a source.
     */
    const embeddable = owner.type === CinemaArtworkOwnerType.MOVIE || owner.type === CinemaArtworkOwnerType.EPISODE

    if (!missing.length || !embeddable || !location.videoPath) {
      return candidates
    }

    const embedded = await this.renderableEmbedded(location.videoPath, rejected)

    for (const kind of missing) {
      const picture = this.pickEmbedded(embedded, kind)

      if (picture) {
        candidates.push({
          kind,
          source: CinemaArtworkSource.EMBEDDED,
          sourcePath: location.videoPath,
          buffer: picture.data,
        })
      }
    }

    return candidates
  }

  /**
   * Whether sharp can render an artwork source. When it cannot, the reason is noted.
   */
  private async isRenderable(input: string | Buffer, label: string, rejected: string[]): Promise<boolean> {
    const reason = await unrenderableImageReason(input)

    if (reason) {
      rejected.push(`${label}: ${reason}`)
      log(LogModule.JOBS, LogLevel.DEBUG, `Skipped cinema artwork ${label}: ${reason}`)
    }

    return !reason
  }

  /**
   * The images a container carries that sharp can render.
   */
  private async renderableEmbedded(videoPath: string, rejected: string[]): Promise<{ data: Buffer, mime: string, name?: string }[]> {
    const renderable: { data: Buffer, mime: string, name?: string }[] = []

    for (const picture of await this.readEmbeddedArtwork(videoPath)) {
      if (!(picture.mime ?? '').toLowerCase().startsWith('image/')) {
        continue
      }

      const label = `${path.basename(videoPath)} (${picture.name ?? 'attached image'})`

      if (await this.isRenderable(picture.data, label, rejected)) {
        renderable.push(picture)
      }
    }

    return renderable
  }

  /**
   * The absolute path of a file found in a folder's listing.
   */
  private inFolder(folder: string, fileName: string | undefined): string | undefined {
    return fileName ? path.join(folder, fileName) : undefined
  }

  /**
   * Chooses which of a container's images stands for one kind.
   */
  private pickEmbedded(
    pictures: { data: Buffer, mime: string, name?: string }[],
    kind: CinemaArtworkKind,
  ): { data: Buffer, mime: string, name?: string } | undefined {
    const images = pictures.filter((picture) => (picture.mime ?? '').toLowerCase().startsWith('image/'))
    const stemOf = (picture: { name?: string }) => picture.name ? splitFileName(picture.name).stem : ''

    if (kind === CinemaArtworkKind.BACKDROP) {
      return images.find((picture) => MatroskaBackdropStems.includes(stemOf(picture)))
    }

    // Containers carry covers, never logos or clearart
    if (kind !== CinemaArtworkKind.POSTER && kind !== CinemaArtworkKind.STILL) {
      return undefined
    }

    // A portrait cover.jpg is the poster; the landscape cover_land.jpg beside it is not
    const portrait = images.filter((picture) => !MatroskaBackdropStems.includes(stemOf(picture)))

    return portrait.find((picture) => MatroskaPosterStems.includes(stemOf(picture))) ?? portrait[0]
  }

  /**
   * Lists a folder once per run.
   */
  private async readFolder(folder: string): Promise<string[]> {
    if (this.folderEntries.has(folder)) {
      return this.folderEntries.get(folder)
    }

    let entries: string[] = []

    try {
      const found = await fs.promises.readdir(folder, { withFileTypes: true })
      entries = found.filter((entry) => entry.isFile()).map((entry) => entry.name)
    } catch (error) {
      log(LogModule.JOBS, LogLevel.DEBUG, `Could not read ${folder} while looking for cinema artwork`)
    }

    this.folderEntries.set(folder, entries)

    return entries
  }

  /**
   * Reads the images a container carries, once per run.
   */
  private async readEmbeddedArtwork(absolutePath: string): Promise<{ data: Buffer, mime: string, name?: string }[]> {
    if (this.embeddedArtwork.has(absolutePath)) {
      return this.embeddedArtwork.get(absolutePath)
    }

    let artwork: { data: Buffer, mime: string, name?: string }[] = []

    try {
      // Embedded artwork only ever comes from the header readers, so ffprobe is not worth a spawn
      const probe = await this.videoProbeService.provider('header').probe(absolutePath)
      artwork = probe?.embeddedArtwork ?? []
    } catch (error) {
      log(LogModule.JOBS, LogLevel.DEBUG, `Could not read embedded artwork from ${absolutePath}: ${error?.message}`)
    }

    this.embeddedArtwork.set(absolutePath, artwork)

    return artwork
  }

  /*
   * An owner with no artwork is not a failed task, it is an owner with no artwork. Recording it
   * as a failure would leave the job permanently errored, and the owners that genuinely were
   * missing a size would never be revisited.
   */
  private async _noArtwork(task: JobTask, owner: ArtworkOwnerRef, rejected: string[] = []): Promise<JobTask> {
    this.ownersWithoutArtwork.add(`${owner.type}:${owner.id}`)

    log(LogModule.JOBS, LogLevel.DEBUG, `No cinema artwork for ${owner.type} ${owner.id}`)

    return await this._taskEnd(task, JobTaskStatus.COMPLETED, {
      results: {
        message: rejected.length
          ? `No usable artwork was found. ${rejected.join('; ')}.`
          : 'No artwork was found.',
      },
    })
  }

  /**
   * Report the owners this run could find no artwork for at all.
   */
  async finalizeRun(job: Job): Promise<void> {
    if (!this.ownersWithoutArtwork.size) {
      return
    }

    const targets = [...this.ownersWithoutArtwork]

    Logger.warn(`Job ${job.id} found no cinema artwork for ${targets.length} item(s); they will display without a poster until artwork is added to the library`, 'Jobs')
    log(LogModule.JOBS, LogLevel.INFO, `Cinema items without artwork: ${targets.join(', ')}`)
  }

  /**
   * Write the status of the task after it's done.
   */
  async _taskEnd(task: JobTask, status: JobTaskStatus, other: Partial<JobTask> = {}): Promise<JobTask> {
    await this.jobTaskRepository.update({ id: task.id }, {
      status,
      ...other,
    })

    return await this.jobTaskRepository.findOne({ where: { id: task.id } })
  }
}
