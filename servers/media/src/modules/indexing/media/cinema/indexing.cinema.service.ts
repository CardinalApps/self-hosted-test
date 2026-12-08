import * as fs from 'fs'
import * as path from 'path'
import { Injectable, Logger } from '@nestjs/common'
import { InjectDataSource } from '@nestjs/typeorm'
import { DataSource, QueryRunner } from 'typeorm'

import { File } from '../../entities/file.entity'
import { RunLogDiff } from '../../entities/run-log.entity'
import { RunLogEvent } from '../../enums'
import { CinemaFileSystemStructureMetadata, CinemaIndexNote, CinemaIndexResult } from '../../types'
import { IndexingEvents } from '../../events'

import { Video } from '../../../video/video.entity'
import { VideoMetadata } from '../../../video/video-metadata.entity'
import { VideoProbeService } from '../../../video/video-probe.service'
import { VideoProbeResult } from '../../../video/types'
import { replaceProbedTracks, videoColumnsFromProbe } from '../../../video/video-probe-writer'

import { Movie } from '../../../movie/movie.entity'
import { TvShow } from '../../../tv/tv-show.entity'
import { TvSeason } from '../../../tv/tv-season.entity'
import { TvEpisode } from '../../../tv/tv-episode.entity'
import { CinemaVideo } from '../../../cinema/cinema-video.entity'
import { CinemaGenre } from '../../../cinema/cinema-genre.entity'
import { CinemaVideoRole } from '../../../cinema/enums'

import { EventService } from '../../../event/event.service'
import { Library } from '../../../library/library.entity'
import { CinemaMatchOverride } from '../../../cinema-match/cinema-match-override.entity'

import { MediaType } from '../../../../utils/media'
import { getMediaDirs } from '../../../../utils/env'
import {
  getMetadataType,
  getTrustedValuesFromFileStats,
  makeMediaFilePathRelative,
  serializeMetadataValue,
} from '../../../../utils/file'
import { sortableString } from '../../../../utils/string'
import { log, LogLevel, LogModule } from '../../../../utils/logging'

import { deriveVersionLabel, FolderListing, resolveMovie, withNfoIdentity } from './movie-folder-structure'
import { findMovieNfoFor, MovieNfo } from './movie-nfo'
import { episodeTitleFromTag, isShowFolderListing, resolveEpisode, TvLibraryFolder } from './tv-folder-structure'
import { movieIdentityKey, showIdentityKey } from './identity-key'
import { MovieResolution, EpisodeResolution, CinemaIds, CinemaNameNote } from './types'
import {
  buildMetadataSnapshot,
  buildRunLogDiff,
  diffMetadataSnapshots,
} from './cinema-metadata-diff'
import { VIDEO_FILE_EXTENSIONS } from './cinema-file-extensions'
import { applicableOverrides, applyEpisodeOverrides, applyMovieOverrides, matchOverrideStructure } from './match-overrides'

/*
  Embedded tag keys the enrichment step actually reads. A change to one of these
  is what makes a re-index redo the catalogue rows; everything else in the
  container (and every fs-stat row) is stored but never re-runs the pipeline.
*/
const ENRICHMENT_KEYS = new Set([
  'embedded:title',
  'embedded:©nam',
  'embedded:desc',
  'embedded:ldes',
  'embedded:©day',
  'embedded:©gen',
  'embedded:genre',
  'embedded:iTunEXTC',
  'embedded:iTunMOVI.studio',
  'embedded:studio',
  'embedded:tvsh',
  'embedded:tvnn',
  'embedded:movie:TITLE',
  'embedded:movie:SYNOPSIS',
  'embedded:movie:DESCRIPTION',
  'embedded:movie:GENRE',
  'embedded:movie:DATE_RELEASED',
  'embedded:movie:LAW_RATING',
  'embedded:movie:IMDB',
  'embedded:movie:TMDB',
  'embedded:movie:TVDB',
  'embedded:episode:TITLE',
  'embedded:episode:SYNOPSIS',
  'embedded:episode:DESCRIPTION',
  'embedded:collection:TITLE',
  'embedded:collection:DESCRIPTION',
  'embedded:collection:SYNOPSIS',
  'embedded:collection:GENRE',
  'sidecar-nfo:file',
  'sidecar-nfo:overview',
  'sidecar-nfo:tagline',
  'sidecar-nfo:releaseDate',
  'sidecar-nfo:contentRating',
  'sidecar-nfo:studio',
  'sidecar-nfo:imdbId',
  'sidecar-nfo:tmdbId',
  'sidecar-nfo:tvdbId',
  'fs-structure:showYearHint',
])

/*
  The folder structure rows. These are identity, so any change to them relinks
  the file to a different movie, show, season or episode.
*/
const IDENTITY_KEYS = new Set([
  'fs-structure:role',
  'fs-structure:title',
  'fs-structure:year',
  'fs-structure:edition',
  'fs-structure:partNumber',
  'fs-structure:versionLabel',
  'fs-structure:extraType',
  'fs-structure:extraTitle',
  'fs-structure:showTitle',
  'fs-structure:showYear',
  'fs-structure:seasonNumber',
  'fs-structure:episodeNumber',
  'fs-structure:episodeEndNumber',
  'fs-structure:episodeTitle',
  'sidecar-nfo:title',
  'sidecar-nfo:year',
  'match-override:paths',
  'match-override:title',
  'match-override:year',
  'match-override:edition',
  'match-override:showTitle',
  'match-override:showYear',
  'match-override:season',
  'match-override:episode',
  'match-override:endEpisode',
  'match-override:imdbId',
  'match-override:tmdbId',
  'match-override:tvdbId',
])

// The rows a probe writes, which a re-resolve of unchanged bytes reuses instead of probing again
const PROBED_FORMATS = new Set(['embedded', 'fs-stat'])

const OVERRIDE_ID_COLUMNS = [['imdb', 'imdbId'], ['tmdb', 'tmdbId'], ['tvdb', 'tvdbId']] as const

/**
 * What the pipeline reads from a probe, whether fresh or stored.
 */
type ProbedMedia = {
  probe: VideoProbeResult | null,
  height?: number,
  width?: number,
  hdrFormat?: string,
  rows: Partial<VideoMetadata>[],
}

/**
 * The catalogue rows the files of a correction were linked to before it, by internal id.
 */
type LeftBehind = {
  movies: Set<number>,
  episodes: Set<number>,
  seasons: Set<number>,
  shows: Set<number>,
}

/**
 * What re-resolving one file did.
 */
export type CinemaReresolveResult = {
  file: File,
  changed: boolean,
  notes: CinemaIndexNote[],
  error?: string,
}

const GENRE_SEPARATORS = /[,;/]/

/**
 * Indexes movie and TV files: one Video row per file with its streams, chapters
 * and metadata rows, the catalogue rows the folder names identify, and the
 * CinemaVideo link that says what the file means in the library.
 *
 * Everything is written through the caller's QueryRunner, top down, because on
 * PostgreSQL a repository read cannot see rows the QueryRunner has inserted but
 * not committed.
 */
@Injectable()
export class CinemaIndexingService {
  private tvLibraryFolders: TvLibraryFolder[] = []

  // Movie folder listings for the current run, so each folder is read from disk once rather than once per file
  private movieFolderListings = new Map<string, FolderListing>()

  // The match overrides for the current run, by media type
  private matchOverrides = new Map<string, CinemaMatchOverride[]>()

  constructor(
    @InjectDataSource()
    private dataSource: DataSource,
    private readonly videoProbeService: VideoProbeService,
    private readonly eventService: EventService,
  ) {}

  /**
   * Reads the Library folders inside the TV share, which decide where the show folders are. Called once per run,
   * before the first file is indexed, so it also forgets the previous run's movie folder listings.
   */
  async loadTvLibraryFolders(): Promise<void> {
    this.movieFolderListings.clear()

    const tvRoot = getMediaDirs().tv

    if (!tvRoot) {
      this.tvLibraryFolders = []
      return
    }

    try {
      const libraries = await this.dataSource.getRepository(Library).find()
      const folders = [...new Set(libraries.flatMap((library) => library.paths ?? []).map((folder) => path.resolve(folder)))]
        .filter((folder) => {
          const relative = path.relative(path.resolve(tvRoot), folder)
          return relative && !relative.startsWith('..') && !path.isAbsolute(relative)
        })

      this.tvLibraryFolders = folders.map((folder) => ({ path: folder, isShowFolder: this.isShowFolder(folder) }))
    } catch (error) {
      Logger.error(`Could not read the Library folders for TV. ${error?.message}`, 'Indexing')
      this.tvLibraryFolders = []
    }
  }

  /**
   * Reads the match overrides. Called once per run, before the first file is indexed, and before a re-resolve.
   */
  async loadMatchOverrides(): Promise<void> {
    this.matchOverrides.clear()

    try {
      for (const override of await this.dataSource.getRepository(CinemaMatchOverride).find()) {
        this.matchOverrides.set(override.mediaType, [...(this.matchOverrides.get(override.mediaType) ?? []), override])
      }
    } catch (error) {
      Logger.error(`Could not read the match overrides. ${error?.message}`, 'Indexing')
    }
  }

  /**
   * Indexes a movie file for the first time.
   */
  async indexMovieFile(file: File, queryRunner: QueryRunner): Promise<CinemaIndexResult> {
    return this.upsert(file, MediaType.MOVIES, queryRunner, false)
  }

  /**
   * Re-indexes a movie file that was previously indexed.
   */
  async updateMovieFile(file: File, queryRunner: QueryRunner): Promise<CinemaIndexResult> {
    return this.upsert(file, MediaType.MOVIES, queryRunner, true)
  }

  /**
   * Indexes a TV file for the first time.
   */
  async indexTvFile(file: File, queryRunner: QueryRunner): Promise<CinemaIndexResult> {
    return this.upsert(file, MediaType.TV, queryRunner, false)
  }

  /**
   * Re-indexes a TV file that was previously indexed.
   */
  async updateTvFile(file: File, queryRunner: QueryRunner): Promise<CinemaIndexResult> {
    return this.upsert(file, MediaType.TV, queryRunner, true)
  }

  // ---------------------------------------------------------------------------
  // Core pipeline
  // ---------------------------------------------------------------------------

  /**
   * The shared index and update path. On update the fresh metadata rows are
   * diffed against the stored ones and the whole catalogue step is skipped when
   * neither the folder structure nor an enrichment tag moved.
   */
  private async upsert(
    file: File,
    mediaType: MediaType,
    queryRunner: QueryRunner,
    isUpdate: boolean,
    reuseProbe = false,
  ): Promise<CinemaIndexResult> {
    const libraryRoot = mediaType === MediaType.MOVIES ? getMediaDirs().movies : getMediaDirs().tv

    if (!libraryRoot) {
      throw new Error(`No ${mediaType} directory is configured`)
    }

    const existingVideo = isUpdate
      ? await queryRunner.manager.findOne(Video, { where: { file: { id: file.id } }, withDeleted: true })
      : null

    const media = reuseProbe && existingVideo
      ? await this.storedProbe(existingVideo, queryRunner)
      : this.freshProbe(await this.probe(file.absolutePath), file)

    const named = mediaType === MediaType.MOVIES
      ? await resolveMovie(
        file.absolutePath,
        libraryRoot,
        (folder) => this.folderHoldsFeatureVideo(folder, queryRunner),
        (folder) => this.readMovieFolder(folder),
      )
      : resolveEpisode(file.absolutePath, libraryRoot, this.tvLibraryFolders)

    const nfo = mediaType === MediaType.MOVIES ? await findMovieNfoFor(file.absolutePath, named as MovieResolution) : null

    const fromNames = nfo
      ? withNfoIdentity(named as MovieResolution, nfo.nfo, file.absolutePath, libraryRoot)
      : named

    // A correction is the user giving the path a better name than the one on disk, so it wins over the names and the NFO
    const overrides = applicableOverrides(file.relativePath, this.matchOverrides.get(mediaType) ?? [])

    const resolution = mediaType === MediaType.MOVIES
      ? applyMovieOverrides(fromNames as MovieResolution, overrides)
      : applyEpisodeOverrides(fromNames as EpisodeResolution, overrides)

    const derivedVersionLabel = deriveVersionLabel(media.height, media.hdrFormat, media.width)

    const structure = mediaType === MediaType.MOVIES
      ? this.movieStructure(named as MovieResolution, resolution as MovieResolution, derivedVersionLabel)
      : this.episodeStructure(resolution as EpisodeResolution, derivedVersionLabel)

    const newRows = [
      ...media.rows,
      ...this.fsStructureRows(structure),
      ...this.nfoRows(nfo),
      ...this.matchOverrideRows(matchOverrideStructure(overrides)),
    ]

    let diff: RunLogDiff | undefined

    if (isUpdate && existingVideo) {
      const oldRows = await queryRunner.manager.find(VideoMetadata, { where: { video: { id: existingVideo.id } } })
      const oldSnapshot = buildMetadataSnapshot(oldRows)
      const newSnapshot = buildMetadataSnapshot(newRows)
      const changes = diffMetadataSnapshots(oldSnapshot, newSnapshot, {
        identity: IDENTITY_KEYS,
        enrichment: ENRICHMENT_KEYS,
      })

      if (!changes.anyChanged) {
        return { changed: false, notes: [] }
      }

      diff = buildRunLogDiff(oldSnapshot, newSnapshot, changes.changedKeys)
    }

    const video = media.probe ? await this.saveVideo(file, media.probe, existingVideo, queryRunner) : existingVideo

    await queryRunner.manager.delete(VideoMetadata, { video: { id: video.id } })
    await queryRunner.manager.save(VideoMetadata, newRows.map((row) => ({ ...row, video })))

    const embedded = newRows.filter((row) => row.metadataFormat === 'embedded')
    const sidecar = newRows.filter((row) => row.metadataFormat === 'sidecar-nfo')

    const link = mediaType === MediaType.MOVIES
      ? await this.linkMovie(file, video, resolution as MovieResolution, structure, embedded, sidecar, queryRunner)
      : await this.linkEpisode(file, video, resolution as EpisodeResolution, structure, embedded, queryRunner)

    this.eventService.emitPrivate(
      isUpdate ? IndexingEvents.VIDEO_UPDATED : IndexingEvents.VIDEO_ADDED,
      video as unknown as Record<string, unknown>,
    )

    log(LogModule.INDEXING, LogLevel.DEBUG, `Linked ${file.relativePath} as ${link.role}`)

    return {
      changed: true,
      notes: this.toRunLogNotes(resolution.notes),
      ...(diff && { diff }),
    }
  }

  /**
   * What the pipeline needs from a fresh probe.
   */
  private freshProbe(probe: VideoProbeResult, file: File): ProbedMedia {
    return {
      probe,
      height: probe.height,
      width: probe.width,
      hdrFormat: this.hdrFormat(probe),
      rows: [...this.embeddedRows(probe), ...this.fsStatRows(file)],
    }
  }

  /**
   * What the last probe of an unchanged file found, read back from its Video row and metadata rows. The rows are
   * read raw, because the metaValue transformer turns `01` into `1` and would rewrite them on the way back.
   */
  private async storedProbe(video: Video, queryRunner: QueryRunner): Promise<ProbedMedia> {
    const rows: Partial<VideoMetadata>[] = await queryRunner.manager
      .createQueryBuilder(VideoMetadata, 'metadata')
      .innerJoin('metadata.video', 'video')
      .select('metadata.metadataType', 'metadataType')
      .addSelect('metadata.metadataFormat', 'metadataFormat')
      .addSelect('metadata.metaKey', 'metaKey')
      .addSelect('metadata.metaValue', 'metaValue')
      .where('video.id = :videoId', { videoId: video.id })
      .andWhere('metadata.metadataFormat IN (:...formats)', { formats: [...PROBED_FORMATS] })
      .andWhere('metadata.deletedAt IS NULL')
      .orderBy('metadata.id', 'ASC')
      .getRawMany()
    const tag = (key: string) => rows.find((row) => row.metadataFormat === 'embedded' && row.metaKey === key)?.metaValue

    return {
      probe: null,
      height: video.height ?? undefined,
      width: video.width ?? undefined,
      hdrFormat: video.hdrFormat ?? tag('hdrFormat') ?? tag('com.apple.quicktime.hdr') ?? undefined,
      rows,
    }
  }

  /**
   * Probes the container. A probe failure is the file's error, never the run's.
   */
  private async probe(absolutePath: string): Promise<VideoProbeResult> {
    try {
      return await this.videoProbeService.probe(absolutePath)
    } catch (error) {
      throw new Error(`Could not probe the video container: ${error?.message}`)
    }
  }

  /**
   * Writes the Video row and replaces its stream and chapter rows.
   */
  private async saveVideo(
    file: File,
    probe: VideoProbeResult,
    existing: Video | null,
    queryRunner: QueryRunner,
  ): Promise<Video> {
    const saved = await queryRunner.manager.save(Video, {
      ...(existing && { id: existing.id }),
      file,
      ...videoColumnsFromProbe(probe),
    } as Partial<Video>)

    if (existing) {
      await queryRunner.manager.restore(Video, { id: saved.id })
    }

    await replaceProbedTracks(queryRunner.manager, saved, probe)

    return saved
  }

  // ---------------------------------------------------------------------------
  // Metadata row builders
  // ---------------------------------------------------------------------------

  /**
   * One row per flattened container tag, exactly as music does with the common
   * and format objects music-metadata returns.
   */
  private embeddedRows(probe: VideoProbeResult): Partial<VideoMetadata>[] {
    return Object.entries(probe.tags ?? {}).map(([metaKey, metaValue]) => ({
      metadataType: getMetadataType(metaValue),
      metadataFormat: 'embedded',
      metaKey,
      metaValue: serializeMetadataValue(metaValue),
    } as Partial<VideoMetadata>))
  }

  /**
   * The file system values that can be trusted, the same set music stores.
   */
  private fsStatRows(file: File): Partial<VideoMetadata>[] {
    const stats = getTrustedValuesFromFileStats(file.absolutePath)

    if (!stats) {
      return []
    }

    return Object.entries(stats).map(([metaKey, metaValue]) => ({
      metadataType: 'string',
      metadataFormat: 'fs-stat',
      metaKey,
      metaValue: serializeMetadataValue(metaValue),
    } as Partial<VideoMetadata>))
  }

  /**
   * Everything the folder grammar read out of the path.
   */
  private fsStructureRows(structure: CinemaFileSystemStructureMetadata): Partial<VideoMetadata>[] {
    return Object.entries(structure)
      .filter(([, value]) => value !== undefined && value !== null)
      .map(([metaKey, metaValue]) => ({
        metadataType: 'string',
        metadataFormat: 'fs-structure',
        metaKey,
        metaValue: serializeMetadataValue(metaValue),
      } as Partial<VideoMetadata>))
  }

  /**
   * What an NFO said, kept as rows beside what the names said.
   */
  private nfoRows(found: { fileName: string, nfo: MovieNfo } | null): Partial<VideoMetadata>[] {
    if (!found) {
      return []
    }

    const { ids, ...fields } = found.nfo
    const values = { file: found.fileName, ...fields, imdbId: ids.imdb, tmdbId: ids.tmdb, tvdbId: ids.tvdb }

    return Object.entries(values)
      .filter(([, value]) => value !== undefined && value !== null)
      .map(([metaKey, metaValue]) => ({
        metadataType: 'string',
        metadataFormat: 'sidecar-nfo',
        metaKey,
        metaValue: serializeMetadataValue(metaValue),
      } as Partial<VideoMetadata>))
  }

  /**
   * What the match overrides of a file said, kept as rows beside what the names said.
   */
  private matchOverrideRows(structure: Record<string, string | number>): Partial<VideoMetadata>[] {
    return Object.entries(structure).map(([metaKey, metaValue]) => ({
      metadataType: 'string',
      metadataFormat: 'match-override',
      metaKey,
      metaValue: serializeMetadataValue(metaValue),
    } as Partial<VideoMetadata>))
  }

  /**
   * Flattens a movie resolution into the folder structure metadata rows. The
   * title and year are what the names said; the folder is the one the movie
   * ended up with, which an NFO can settle.
   */
  private movieStructure(named: MovieResolution, resolution: MovieResolution, derivedVersionLabel?: string): CinemaFileSystemStructureMetadata {
    const versionLabel = resolution.versionLabel ?? derivedVersionLabel

    return {
      role: resolution.role,
      title: named.identity.title,
      year: named.identity.year ?? undefined,
      edition: resolution.edition,
      partNumber: resolution.partNumber,
      versionLabel,
      extraType: resolution.extraType,
      extraTitle: resolution.extraTitle,
      imdbId: resolution.identity.ids.imdb,
      tmdbId: resolution.identity.ids.tmdb,
      tvdbId: resolution.identity.ids.tvdb,
      itemFolder: this.toRelativeFolder(resolution.movieFolder),
    }
  }

  /**
   * Flattens an episode resolution into the folder structure metadata rows.
   */
  private episodeStructure(resolution: EpisodeResolution, derivedVersionLabel?: string): CinemaFileSystemStructureMetadata {
    const versionLabel = resolution.versionLabel ?? derivedVersionLabel

    return {
      role: resolution.role,
      showTitle: resolution.show?.title,
      showYear: resolution.show?.year ?? undefined,
      showYearHint: resolution.showYearHint,
      seasonNumber: resolution.season ?? undefined,
      episodeNumber: resolution.episode ?? undefined,
      episodeEndNumber: resolution.endEpisode,
      episodeTitle: resolution.title,
      versionLabel,
      extraType: resolution.extraType,
      extraTitle: resolution.extraTitle,
      imdbId: resolution.show?.ids.imdb,
      tmdbId: resolution.show?.ids.tmdb,
      tvdbId: resolution.show?.ids.tvdb,
      itemFolder: this.toRelativeFolder(resolution.itemFolder),
      seasonFolder: this.toRelativeFolder(resolution.seasonFolder),
      showFolder: this.toRelativeFolder(resolution.showFolder),
    }
  }

  /**
   * ffprobe reads the HDR format from the stream; without it, only a tag can say.
   */
  private hdrFormat(probe: VideoProbeResult): string | undefined {
    const value = probe.hdrFormat ?? probe.tags?.hdrFormat ?? probe.tags?.['com.apple.quicktime.hdr']
    return value ? String(value) : undefined
  }

  // ---------------------------------------------------------------------------
  // Catalogue: movies
  // ---------------------------------------------------------------------------

  /**
   * Gets or creates the movie the file belongs to and writes the link row.
   */
  private async linkMovie(
    file: File,
    video: Video,
    resolution: MovieResolution,
    structure: CinemaFileSystemStructureMetadata,
    embedded: Partial<VideoMetadata>[],
    sidecar: Partial<VideoMetadata>[],
    queryRunner: QueryRunner,
  ): Promise<CinemaVideo> {
    let movie: Movie | null = null

    if (resolution.role !== CinemaVideoRole.UNSORTED) {
      movie = await this.getOrCreateMovie(resolution, structure, embedded, sidecar, queryRunner)
    }

    const link = await this.saveCinemaVideo(video, {
      role: resolution.role,
      edition: resolution.edition ?? null,
      partNumber: resolution.partNumber ?? null,
      versionLabel: structure.versionLabel ?? null,
      extraType: resolution.extraType ?? null,
      extraTitle: resolution.extraTitle ?? null,
      itemFolder: structure.itemFolder ?? null,
      seasonFolder: null,
      showFolder: null,
      movie,
      episode: null,
      season: null,
      show: null,
      sortKey: this.buildSortKey(file, resolution.partNumber, structure.versionLabel, resolution.edition),
    }, queryRunner)

    if (movie) {
      await this.refreshMovieAggregates(movie, queryRunner)
    }

    return link
  }

  /**
   * Finds, restores or creates the Movie the names or the NFO identify, then
   * enriches it from the NFO and the container tags, in that order, without
   * ever overwriting what is already there.
   */
  private async getOrCreateMovie(
    resolution: MovieResolution,
    structure: CinemaFileSystemStructureMetadata,
    embedded: Partial<VideoMetadata>[],
    sidecar: Partial<VideoMetadata>[],
    queryRunner: QueryRunner,
  ): Promise<Movie> {
    const identityKey = movieIdentityKey(resolution.identity.title, resolution.identity.year)
    const existing = await queryRunner.manager.findOne(Movie, { where: { identityKey }, withDeleted: true })

    let movie = existing

    if (existing?.deletedAt) {
      await queryRunner.manager.restore(Movie, { id: existing.id })
    }

    if (!movie) {
      const created = await queryRunner.manager.save(Movie, {
        title: resolution.identity.title,
        sortTitle: sortableString(resolution.identity.title),
        year: resolution.identity.year ?? null,
        identityKey,
      } as Partial<Movie>)
      movie = await queryRunner.manager.findOne(Movie, { where: { id: created.id } })
      this.eventService.emitPublic(IndexingEvents.MOVIE_ADDED, movie as unknown as Record<string, unknown>)
    }

    const patch: Partial<Movie> = {}

    const fromNfo = (key: string) => this.firstValue(sidecar, [key])

    this.fillWhenEmpty(patch, movie, 'overview', fromNfo('overview') ?? this.firstValue(embedded, ['ldes', 'desc', 'movie:SYNOPSIS', 'movie:DESCRIPTION']))
    this.fillWhenEmpty(patch, movie, 'tagline', fromNfo('tagline') ?? this.firstValue(embedded, ['movie:SUBTITLE']))
    this.fillWhenEmpty(patch, movie, 'releaseDate', fromNfo('releaseDate') ?? this.firstValue(embedded, ['©day', 'movie:DATE_RELEASED']))
    this.fillWhenEmpty(patch, movie, 'contentRating', fromNfo('contentRating') ?? this.firstValue(embedded, ['iTunEXTC', 'movie:LAW_RATING']))
    this.fillWhenEmpty(patch, movie, 'studio', fromNfo('studio') ?? this.firstValue(embedded, ['iTunMOVI.studio', 'studio']))
    this.fillWhenEmpty(patch, movie, 'imdbId', fromNfo('imdbId') ?? structure.imdbId ?? this.firstValue(embedded, ['movie:IMDB']))
    this.fillWhenEmpty(patch, movie, 'tmdbId', fromNfo('tmdbId') ?? structure.tmdbId ?? this.firstValue(embedded, ['movie:TMDB']))
    this.fillWhenEmpty(patch, movie, 'tvdbId', fromNfo('tvdbId') ?? structure.tvdbId ?? this.firstValue(embedded, ['movie:TVDB']))
    this.takeOverrideIds(patch, movie, resolution.overrideIds)

    const genres = await this.getOrCreateGenres(embedded, queryRunner)

    if (Object.keys(patch).length || genres.length) {
      await queryRunner.manager.save(Movie, {
        id: movie.id,
        ...patch,
        ...(genres.length && { genres }),
      } as Partial<Movie>)
      Object.assign(movie, patch)
      this.eventService.emitPublic(IndexingEvents.MOVIE_UPDATED, movie as unknown as Record<string, unknown>)
    }

    return movie
  }

  /**
   * Recomputes the movie columns that are denormalized at index time: the
   * primary version's runtime and resolution label.
   */
  private async refreshMovieAggregates(movie: Movie, queryRunner: QueryRunner): Promise<void> {
    const versions = await queryRunner.manager.find(CinemaVideo, {
      where: { movie: { id: movie.id }, role: CinemaVideoRole.FEATURE },
      relations: { video: { file: true } },
      order: { sortKey: 'ASC' },
    })

    const live = versions.filter((version) => version.video?.file)
    const primary = live[0]

    await queryRunner.manager.save(Movie, {
      id: movie.id,
      runtimeSeconds: primary?.video?.durationSeconds ?? null,
      primaryVersionLabel: primary?.versionLabel ?? null,
    } as Partial<Movie>)
  }

  // ---------------------------------------------------------------------------
  // Catalogue: TV
  // ---------------------------------------------------------------------------

  /**
   * Gets or creates show, season and episode top down, then writes the link row.
   */
  private async linkEpisode(
    file: File,
    video: Video,
    resolution: EpisodeResolution,
    structure: CinemaFileSystemStructureMetadata,
    embedded: Partial<VideoMetadata>[],
    queryRunner: QueryRunner,
  ): Promise<CinemaVideo> {
    let show: TvShow | null = null
    let season: TvSeason | null = null
    let episode: TvEpisode | null = null

    if (resolution.show) {
      show = await this.getOrCreateShow(resolution, embedded, queryRunner)
    }

    const wantsSeason = show
      && resolution.role !== CinemaVideoRole.UNSORTED
      && resolution.season !== null
      && resolution.season !== undefined

    if (wantsSeason) {
      season = await this.getOrCreateSeason(show, resolution.season, queryRunner)
    }

    if (season && resolution.role === CinemaVideoRole.FEATURE && resolution.episode !== null) {
      episode = await this.getOrCreateEpisode(show, season, resolution, embedded, queryRunner)
    }

    const link = await this.saveCinemaVideo(video, {
      role: resolution.role,
      edition: null,
      partNumber: resolution.partNumber ?? null,
      versionLabel: structure.versionLabel ?? null,
      extraType: resolution.extraType ?? null,
      extraTitle: resolution.extraTitle ?? null,
      itemFolder: structure.itemFolder ?? null,
      seasonFolder: structure.seasonFolder ?? null,
      showFolder: structure.showFolder ?? null,
      movie: null,
      episode,
      // Extras hang off the season or the show they sit in; episodes reach both through their season
      season: episode ? null : season,
      show: episode ? null : show,
      sortKey: this.buildSortKey(file, resolution.partNumber, structure.versionLabel, null),
    }, queryRunner)

    if (show) {
      await this.refreshShowAggregates(show, queryRunner)
    }

    return link
  }

  /**
   * Finds, restores or creates the show the folder names.
   */
  private async getOrCreateShow(
    resolution: EpisodeResolution,
    embedded: Partial<VideoMetadata>[],
    queryRunner: QueryRunner,
  ): Promise<TvShow> {
    const identityKey = showIdentityKey(resolution.show.title, resolution.show.year)
    const existing = await queryRunner.manager.findOne(TvShow, { where: { identityKey }, withDeleted: true })

    let show = existing

    if (existing?.deletedAt) {
      await queryRunner.manager.restore(TvShow, { id: existing.id })
    }

    if (!show) {
      const created = await queryRunner.manager.save(TvShow, {
        title: resolution.show.title,
        sortTitle: sortableString(resolution.show.title),
        year: resolution.show.year ?? resolution.showYearHint ?? null,
        identityKey,
      } as Partial<TvShow>)
      show = await queryRunner.manager.findOne(TvShow, { where: { id: created.id } })
      this.eventService.emitPublic(IndexingEvents.TV_SHOW_ADDED, show as unknown as Record<string, unknown>)
    }

    const patch: Partial<TvShow> = {}

    this.fillWhenEmpty(patch, show, 'year', resolution.showYearHint)
    this.fillWhenEmpty(patch, show, 'overview', this.firstValue(embedded, ['collection:DESCRIPTION', 'collection:SYNOPSIS']))
    this.fillWhenEmpty(patch, show, 'network', this.firstValue(embedded, ['tvnn']))
    this.fillWhenEmpty(patch, show, 'contentRating', this.firstValue(embedded, ['iTunEXTC', 'collection:LAW_RATING']))
    this.fillWhenEmpty(patch, show, 'imdbId', resolution.show.ids.imdb ?? this.firstValue(embedded, ['collection:IMDB']))
    this.fillWhenEmpty(patch, show, 'tmdbId', resolution.show.ids.tmdb ?? this.firstValue(embedded, ['collection:TMDB']))
    this.fillWhenEmpty(patch, show, 'tvdbId', resolution.show.ids.tvdb ?? this.firstValue(embedded, ['collection:TVDB']))
    this.takeOverrideIds(patch, show, resolution.overrideIds)

    const genres = await this.getOrCreateGenres(embedded, queryRunner)

    if (Object.keys(patch).length || genres.length) {
      await queryRunner.manager.save(TvShow, {
        id: show.id,
        ...patch,
        ...(genres.length && { genres }),
      } as Partial<TvShow>)
      Object.assign(show, patch)
      this.eventService.emitPublic(IndexingEvents.TV_SHOW_UPDATED, show as unknown as Record<string, unknown>)
    }

    return show
  }

  /**
   * Finds, restores or creates one season of a show. A season that was
   * de-indexed and comes back keeps its ids, and the history pointing at them.
   */
  private async getOrCreateSeason(show: TvShow, number: number, queryRunner: QueryRunner): Promise<TvSeason> {
    const existing = await queryRunner.manager.findOne(TvSeason, {
      where: { show: { id: show.id }, number },
      withDeleted: true,
    })

    if (existing) {
      if (existing.deletedAt) {
        await queryRunner.manager.restore(TvSeason, { id: existing.id })
      }
      return existing
    }

    const created = await queryRunner.manager.save(TvSeason, { show, number } as Partial<TvSeason>)
    return queryRunner.manager.findOne(TvSeason, { where: { id: created.id } })
  }

  /**
   * Finds, restores or creates one episode. A multi-episode file is one row
   * spanning the numbers it holds.
   */
  private async getOrCreateEpisode(
    show: TvShow,
    season: TvSeason,
    resolution: EpisodeResolution,
    embedded: Partial<VideoMetadata>[],
    queryRunner: QueryRunner,
  ): Promise<TvEpisode> {
    const existing = await queryRunner.manager.findOne(TvEpisode, {
      where: { season: { id: season.id }, number: resolution.episode },
      withDeleted: true,
    })

    let episode = existing

    if (existing?.deletedAt) {
      await queryRunner.manager.restore(TvEpisode, { id: existing.id })
    }

    const title = resolution.title
      ?? ['©nam', 'episode:TITLE', 'title'].map((key) => episodeTitleFromTag(this.firstValue(embedded, [key]))).find(Boolean)
      ?? `Episode ${resolution.episode}`

    if (!episode) {
      const created = await queryRunner.manager.save(TvEpisode, {
        season,
        number: resolution.episode,
        endNumber: resolution.endEpisode ?? null,
        airDate: resolution.airDate ?? null,
        title,
        sortTitle: sortableString(title),
      } as Partial<TvEpisode>)
      episode = await queryRunner.manager.findOne(TvEpisode, { where: { id: created.id } })
      this.eventService.emitPublic(IndexingEvents.TV_EPISODE_ADDED, {
        ...episode,
        tvShowId: show.tvShowId,
      } as unknown as Record<string, unknown>)
      return episode
    }

    const patch: Partial<TvEpisode> = {}

    if (resolution.endEpisode !== undefined && episode.endNumber !== resolution.endEpisode) {
      patch.endNumber = resolution.endEpisode
    }

    this.fillWhenEmpty(patch, episode, 'overview', this.firstValue(embedded, ['ldes', 'desc', 'episode:SYNOPSIS', 'episode:DESCRIPTION']))
    this.fillWhenEmpty(patch, episode, 'airDate', resolution.airDate ?? this.firstValue(embedded, ['©day', 'episode:DATE_RELEASED']))

    if (Object.keys(patch).length) {
      await queryRunner.manager.save(TvEpisode, { id: episode.id, ...patch } as Partial<TvEpisode>)
      Object.assign(episode, patch)
      this.eventService.emitPublic(IndexingEvents.TV_EPISODE_UPDATED, episode as unknown as Record<string, unknown>)
    }

    return episode
  }

  /**
   * Recomputes the show and season columns that are denormalized at index time.
   */
  private async refreshShowAggregates(show: TvShow, queryRunner: QueryRunner): Promise<void> {
    const seasons = await queryRunner.manager.find(TvSeason, {
      where: { show: { id: show.id } },
      relations: { episodes: { videos: { video: { file: true } } } },
    })

    let episodeCount = 0
    let seasonCount = 0
    let totalRuntimeSeconds = 0
    let newestEpisodeAt: Date | null = null

    for (const season of seasons) {
      const liveEpisodes = (season.episodes ?? []).filter((episode) => {
        return (episode.videos ?? []).some((cinemaVideo) => cinemaVideo.video?.file)
      })

      await queryRunner.manager.save(TvSeason, { id: season.id, episodeCount: liveEpisodes.length } as Partial<TvSeason>)

      episodeCount += liveEpisodes.length

      if (liveEpisodes.length) {
        seasonCount++
      }

      for (const episode of liveEpisodes) {
        const duration = episode.videos?.[0]?.video?.durationSeconds
        if (duration) {
          totalRuntimeSeconds += duration
        }
        if (!newestEpisodeAt || episode.createdAt > newestEpisodeAt) {
          newestEpisodeAt = episode.createdAt
        }
      }
    }

    await queryRunner.manager.save(TvShow, {
      id: show.id,
      seasonCount,
      episodeCount,
      totalRuntimeSeconds: totalRuntimeSeconds || null,
      newestEpisodeAt,
    } as Partial<TvShow>)
  }

  // ---------------------------------------------------------------------------
  // Shared helpers
  // ---------------------------------------------------------------------------

  /**
   * Writes the link row that says what this video means in the library.
   */
  private async saveCinemaVideo(
    video: Video,
    fields: Partial<CinemaVideo>,
    queryRunner: QueryRunner,
  ): Promise<CinemaVideo> {
    const existing = await queryRunner.manager.findOne(CinemaVideo, {
      where: { video: { id: video.id } },
      withDeleted: true,
    })

    if (existing?.deletedAt) {
      await queryRunner.manager.restore(CinemaVideo, { id: existing.id })
    }

    const saved = await queryRunner.manager.save(CinemaVideo, {
      ...(existing && { id: existing.id }),
      video,
      ...fields,
    } as Partial<CinemaVideo>)

    return queryRunner.manager.findOne(CinemaVideo, { where: { id: saved.id } })
  }

  /**
   * Genres arrive as one tag holding several names separated by commas,
   * semicolons or slashes.
   */
  private async getOrCreateGenres(
    embedded: Partial<VideoMetadata>[],
    queryRunner: QueryRunner,
  ): Promise<CinemaGenre[]> {
    const raw = this.firstValue(embedded, ['©gen', 'genre', 'movie:GENRE', 'collection:GENRE'])

    if (!raw) {
      return []
    }

    const names = raw
      .split(GENRE_SEPARATORS)
      .map((name) => name.trim())
      .filter(Boolean)

    const genres: CinemaGenre[] = []

    for (const name of names) {
      const existing = await queryRunner.manager.findOne(CinemaGenre, { where: { name }, withDeleted: true })

      if (existing) {
        if (existing.deletedAt) {
          await queryRunner.manager.restore(CinemaGenre, { id: existing.id })
        }
        genres.push(existing)
        continue
      }

      const created = await queryRunner.manager.save(CinemaGenre, {
        name,
        sortName: sortableString(name),
      } as Partial<CinemaGenre>)
      genres.push(await queryRunner.manager.findOne(CinemaGenre, { where: { id: created.id } }))
    }

    return genres
  }

  /**
   * Orders the versions and parts of one movie or episode: part number first,
   * then version label, then the file name so the order never flickers.
   */
  private buildSortKey(file: File, partNumber?: number | null, versionLabel?: string | null, edition?: string | null): string {
    const part = String(partNumber ?? 0).padStart(4, '0')
    return [part, versionLabel ?? '', edition ?? '', path.basename(file.relativePath)].join('|')
  }

  /**
   * Only fills a column that is still empty. An enrichment source never
   * overwrites a value that is already there.
   */
  private fillWhenEmpty<T>(patch: T, current: T, key: keyof T, value: unknown): void {
    if (value == null || value === '') {
      return
    }
    if (current[key] != null && current[key] !== '') {
      return
    }
    patch[key] = value as T[keyof T]
  }

  /**
   * The ids a match override gives are the user's word, so unlike every enrichment source they replace what is there.
   */
  private takeOverrideIds(patch: Partial<Movie | TvShow>, current: Movie | TvShow, ids?: CinemaIds): void {
    for (const [key, column] of OVERRIDE_ID_COLUMNS) {
      if (ids?.[key] && current[column] !== ids[key]) {
        patch[column] = ids[key]
      }
    }
  }

  /**
   * The first of several metadata keys that carries a value.
   */
  private firstValue(rows: Partial<VideoMetadata>[], keys: string[]): string | undefined {
    for (const key of keys) {
      const row = rows.find((candidate) => candidate.metaKey === key)
      if (row?.metaValue != null && row.metaValue !== '') {
        return String(row.metaValue)
      }
    }
    return undefined
  }

  /**
   * Turns a folder path into the media-directory-relative form the artwork job
   * and the detail endpoints look things up by.
   */
  private toRelativeFolder(absoluteFolder: string | null | undefined): string | undefined {
    if (!absoluteFolder) {
      return undefined
    }

    try {
      return makeMediaFilePathRelative(absoluteFolder)
    } catch {
      return undefined
    }
  }

  /**
   * Maps the grammar's notes to the run log events the admin renders.
   */
  private toRunLogNotes(notes: CinemaNameNote[]): CinemaIndexNote[] {
    return notes.map((note) => ({
      event: note.kind === 'unsorted'
        ? RunLogEvent.FILE_UNSORTED
        : note.kind === 'mismatch'
          ? RunLogEvent.CINEMA_NAME_MISMATCH
          : RunLogEvent.CINEMA_NAME_SUSPECT,
      reason: note.reason,
    }))
  }

  /**
   * Whether a Library folder in the TV share is a show folder, by what it holds.
   */
  private isShowFolder(folder: string): boolean {
    try {
      const entries = fs.readdirSync(folder, { withFileTypes: true })
      return isShowFolderListing(path.basename(folder), entries.map((entry) => ({ name: entry.name, isDirectory: entry.isDirectory() })))
    } catch (error) {
      log(LogModule.INDEXING, LogLevel.DEBUG, `Could not read the Library folder ${folder}`)
      return false
    }
  }

  /**
   * Whether a movie folder holds a feature video, which is what decides that an
   * `Extras` folder beside it belongs to a movie at all. The disk answers for
   * files this run has not reached yet; the index answers for a folder whose
   * feature has since been moved away.
   */
  private async folderHoldsFeatureVideo(folder: string, queryRunner: QueryRunner): Promise<boolean> {
    try {
      const entries = fs.readdirSync(folder, { withFileTypes: true })
      const holdsVideo = entries.some((entry) => {
        return entry.isFile() && VIDEO_FILE_EXTENSIONS.has(path.extname(entry.name).slice(1).toLowerCase())
      })
      if (holdsVideo) {
        return true
      }
    } catch (error) {
      log(LogModule.INDEXING, LogLevel.DEBUG, `Could not read ${folder} while resolving an extras folder`)
    }

    const itemFolder = this.toRelativeFolder(folder)

    if (!itemFolder) {
      return false
    }

    const indexed = await queryRunner.manager.count(CinemaVideo, {
      where: { itemFolder, role: CinemaVideoRole.FEATURE },
    })

    return indexed > 0
  }

  /**
   * The video files and subfolders directly in a movie file's folder, read once per run. An unreadable folder
   * lists nothing, which leaves the file to the rules that need no listing.
   */
  private async readMovieFolder(folder: string): Promise<FolderListing> {
    const cached = this.movieFolderListings.get(folder)

    if (cached) {
      return cached
    }

    const listing: FolderListing = { videos: [], folders: [] }

    try {
      for (const entry of await fs.promises.readdir(folder, { withFileTypes: true })) {
        if (entry.isDirectory()) {
          listing.folders.push(entry.name)
        } else if (entry.isFile() && VIDEO_FILE_EXTENSIONS.has(path.extname(entry.name).slice(1).toLowerCase())) {
          listing.videos.push(entry.name)
        }
      }
    } catch (error) {
      log(LogModule.INDEXING, LogLevel.DEBUG, `Could not read ${folder} while naming a movie`)
    }

    this.movieFolderListings.set(folder, listing)
    return listing
  }

  // ---------------------------------------------------------------------------
  // Corrections
  // ---------------------------------------------------------------------------

  /**
   * Re-resolves indexed files after a match override covering them was created, changed or deleted. Their bytes
   * have not changed, so the stored probe stands in for a new one, and the override rows are what makes the
   * update see a change.
   *
   * Unlike a run, a correction tidies up after itself: a movie, episode, season or show it left with nothing to
   * play is soft deleted, which keeps its ids for when the override goes and the files come back to it.
   */
  async reresolveFiles(files: File[]): Promise<CinemaReresolveResult[]> {
    await this.loadTvLibraryFolders()
    await this.loadMatchOverrides()

    const left: LeftBehind = { movies: new Set(), episodes: new Set(), seasons: new Set(), shows: new Set() }
    const results: CinemaReresolveResult[] = []

    for (const file of files) {
      const before = await this.dataSource.getRepository(CinemaVideo).findOne({
        where: { video: { file: { id: file.id } } },
        relations: { movie: true, episode: { season: { show: true } }, season: { show: true }, show: true },
      })

      const queryRunner = this.dataSource.createQueryRunner()
      await queryRunner.connect()
      await queryRunner.startTransaction()

      try {
        const result = await this.upsert(file, file.mediaType as MediaType, queryRunner, true, true)
        await queryRunner.commitTransaction()
        results.push({ file, changed: result.changed, notes: result.notes })

        if (result.changed && before) {
          this.collectLeftBehind(before, left)
        }
      } catch (error) {
        await queryRunner.rollbackTransaction()
        Logger.error(`Could not re-resolve ${file.relativePath}. ${error?.message}`, 'Indexing')
        results.push({ file, changed: false, notes: [], error: error?.message })
      } finally {
        await queryRunner.release()
      }
    }

    await this.tidyLeftBehind(left)

    return results
  }

  /**
   * Notes the catalogue rows a file was linked to before it moved.
   */
  private collectLeftBehind(link: CinemaVideo, left: LeftBehind): void {
    const season = link.episode?.season ?? link.season
    const show = season?.show ?? link.show

    if (link.movie) left.movies.add(link.movie.id)
    if (link.episode) left.episodes.add(link.episode.id)
    if (season) left.seasons.add(season.id)
    if (show) left.shows.add(show.id)
  }

  /**
   * Soft deletes the rows a correction left with nothing to play, and recounts the ones it only made smaller.
   */
  private async tidyLeftBehind(left: LeftBehind): Promise<void> {
    if (!left.movies.size && !left.shows.size) {
      return
    }

    const queryRunner = this.dataSource.createQueryRunner()
    await queryRunner.connect()
    await queryRunner.startTransaction()

    const { manager } = queryRunner
    const isLive = (links?: CinemaVideo[]) => (links ?? []).some((link) => link.video?.file)

    try {
      for (const id of left.movies) {
        const movie = await manager.findOne(Movie, { where: { id }, relations: { videos: { video: { file: true } } } })
        if (!movie) continue

        if (isLive(movie.videos)) {
          await this.refreshMovieAggregates(movie, queryRunner)
        } else {
          await manager.softDelete(Movie, id)
        }
      }

      for (const id of left.episodes) {
        const episode = await manager.findOne(TvEpisode, { where: { id }, relations: { videos: { video: { file: true } } } })
        if (episode && !isLive(episode.videos)) {
          await manager.softDelete(TvEpisode, id)
        }
      }

      for (const id of left.seasons) {
        const season = await manager.findOne(TvSeason, { where: { id }, relations: { episodes: true } })
        if (!season || season.episodes?.length) continue

        const extras = await manager.find(CinemaVideo, { where: { season: { id } }, relations: { video: { file: true } } })
        if (!isLive(extras)) {
          await manager.softDelete(TvSeason, id)
        }
      }

      for (const id of left.shows) {
        const show = await manager.findOne(TvShow, { where: { id }, relations: { seasons: true } })
        if (!show) continue

        const extras = await manager.find(CinemaVideo, { where: { show: { id } }, relations: { video: { file: true } } })

        if (show.seasons?.length || isLive(extras)) {
          await this.refreshShowAggregates(show, queryRunner)
        } else {
          await manager.softDelete(TvShow, id)
        }
      }

      await queryRunner.commitTransaction()
    } catch (error) {
      await queryRunner.rollbackTransaction()
      Logger.error(`Could not tidy the rows a correction left behind. ${error?.message}`, 'Indexing')
    } finally {
      await queryRunner.release()
    }
  }

  // ---------------------------------------------------------------------------
  // De-indexing
  // ---------------------------------------------------------------------------

  /**
   * Soft deletes the video rows behind files that were just de-indexed. The
   * database cascade only fires on a hard delete, so a soft de-index has to
   * take the video and its link row down itself.
   */
  async softDeleteVideosForFiles(fileIds: number[]): Promise<void> {
    if (!fileIds.length) {
      return
    }

    const videos = await this.dataSource.getRepository(Video).find({
      where: fileIds.map((id) => ({ file: { id } })),
      relations: { file: true },
      withDeleted: true,
    })

    if (!videos.length) {
      return
    }

    const videoIds = videos.map((video) => video.id)

    await this.dataSource.getRepository(CinemaVideo).softDelete(
      videoIds.map((id) => ({ video: { id } })),
    )
    await this.dataSource.getRepository(Video).softDelete(videoIds)
  }

  /**
   * Soft deletes catalogue rows that no longer hold a playable file. Runs only
   * after an explicit de-index; indexing runs never delete anything.
   */
  async pruneEmpty(): Promise<{ movies: number, episodes: number, seasons: number, shows: number }> {
    const pruned = { movies: 0, episodes: 0, seasons: 0, shows: 0 }

    const movies = await this.dataSource.getRepository(Movie).find({
      relations: { videos: { video: { file: true } } },
    })
    const emptyMovies = movies
      .filter((movie) => !(movie.videos ?? []).some((cinemaVideo) => cinemaVideo.video?.file))
      .map((movie) => movie.id)

    if (emptyMovies.length) {
      await this.dataSource.getRepository(Movie).softDelete(emptyMovies)
      pruned.movies = emptyMovies.length
    }

    const episodes = await this.dataSource.getRepository(TvEpisode).find({
      relations: { videos: { video: { file: true } } },
    })
    const emptyEpisodes = episodes
      .filter((episode) => !(episode.videos ?? []).some((cinemaVideo) => cinemaVideo.video?.file))
      .map((episode) => episode.id)

    if (emptyEpisodes.length) {
      await this.dataSource.getRepository(TvEpisode).softDelete(emptyEpisodes)
      pruned.episodes = emptyEpisodes.length
    }

    const seasons = await this.dataSource.getRepository(TvSeason).find({
      relations: { episodes: true, show: true },
    })
    const emptySeasons = seasons.filter((season) => !(season.episodes ?? []).length)

    if (emptySeasons.length) {
      await this.dataSource.getRepository(TvSeason).softDelete(emptySeasons.map((season) => season.id))
      pruned.seasons = emptySeasons.length
    }

    const shows = await this.dataSource.getRepository(TvShow).find({
      relations: { seasons: true },
    })
    const emptyShows: number[] = []

    for (const show of shows) {
      if ((show.seasons ?? []).length) {
        continue
      }
      if (await this.showHasLiveVideos(show)) {
        continue
      }
      emptyShows.push(show.id)
    }

    if (emptyShows.length) {
      await this.dataSource.getRepository(TvShow).softDelete(emptyShows)
      pruned.shows = emptyShows.length
    }

    Logger.log(`Pruned empty cinema rows: ${JSON.stringify(pruned)}`, 'Indexing')

    return pruned
  }

  /**
   * A show whose only files are show-level extras still has something to play.
   */
  private async showHasLiveVideos(show: TvShow): Promise<boolean> {
    const links = await this.dataSource.getRepository(CinemaVideo).find({
      where: { show: { id: show.id } },
      relations: { video: { file: true } },
    })

    return links.some((link) => link.video?.file)
  }
}
