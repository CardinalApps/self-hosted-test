import { Injectable, Logger } from '@nestjs/common'
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm'
import { Repository, DataSource, QueryRunner, EntityManager } from 'typeorm'
import * as path from 'path'

import { File } from '../../entities/file.entity'
import { MusicTrack } from '../../../music-track/music-track.entity'
import { MusicTrackMetadata } from '../../../music-track/music-track-metadata.entity'
import { MusicTrackService } from '../../../music-track/music-track.service'
import { EventService } from '../../../event/event.service'
import { MusicArtist } from '../../../music-artist/music-artist.entity'
import { MusicArtistService } from '../../../music-artist/music-artist.service'
import { MusicRelease } from '../../../music-release/music-release.entity'
import { MusicReleaseMetadata } from '../../../music-release/music-release-metadata.entity'
import { MusicReleaseService } from '../../../music-release/music-release.service'
import { MusicGenre } from '../../../music-genres/music-genre.entity'
import { MusicGenreService } from '../../../music-genres/music-genre.service'
import { IndexingEvents } from '../../events'

import { MusicFileSystemStructureMetadata } from '../../types'
import { IndexingFallbacks } from '../../enums'
import { ReleaseType } from '../../../music-release/enums'

import { sortableString } from '../../../../utils/string'
import {
  getMetadataType,
  serializeMetadataValue,
  getTrustedValuesFromFileStats,
  readEmbeddedMusicMetadata,
} from '../../../../utils/file'
import { envVar } from '../../../../utils/env'

import { findFolderStructureMetadata, findReleaseFolder, splitDiscMarker } from './indexing.music-folder-structure'
import {
  buildKioskEmbeddedMetadata,
  buildKioskFileStatMetadata,
  buildKioskFolderStructureMetadata,
} from './indexing.music-kiosk'
import {
  buildMetadataSnapshot,
  diffMetadataSnapshots,
} from './indexing.music-metadata-diff'
import {
  ReleaseMatch,
  ReleaseTrackIdentity,
  VARIOUS_ARTISTS,
  commonReleaseTitle,
  matchRelease,
  releaseArtistByMajority,
} from './indexing.music-release-identity'

// Release metadata row that records each folder a release's tracks live in
const RELEASE_FOLDER_KEY = 'releaseFolder'

// The track metadata that describes the release a track belongs to
const RELEASE_IDENTITY_KEYS = [
  'album', 'albumsort', 'albumartist', 'albumartistsort', 'disk', 'disc', 'year', 'date', 'releaseName', 'discNumber',
]

// Release IDs per identity query, below the bound-parameter limits of both databases
const RELEASE_ID_CHUNK = 500

// A tag value as text. Stored metadata reads numeric-looking values back as numbers: the album `18`, the artist `1755`
function tagText(value: unknown): string | null {
  return value === null || value === undefined || value === '' ? null : String(value)
}

/**
 * Handles everything needed to index a music track.
 */
@Injectable()
export class MusicIndexingService {
  constructor(
    @InjectDataSource()
    private dataSource: DataSource,
    @InjectRepository(MusicTrack)
    private musicTrackRepository: Repository<MusicTrack>,
    @InjectRepository(MusicArtist)
    private musicArtistRepository: Repository<MusicArtist>,
    @InjectRepository(MusicRelease)
    private musicReleaseRepository: Repository<MusicRelease>,
    @InjectRepository(MusicTrackMetadata)
    private musicTrackMetadataRepository: Repository<MusicTrackMetadata>,
    @InjectRepository(File)
    private fileRepository: Repository<File>,
    private readonly musicTrackService: MusicTrackService,
    private readonly musicReleaseService: MusicReleaseService,
    private readonly musicArtistService: MusicArtistService,
    private readonly musicGenreService: MusicGenreService,
    private readonly eventService: EventService,
  ) {}

  /**
   * Indexes a music track for the first time.
   */
  async indexMusicTrackEntities(file: File, queryRunner?: QueryRunner): Promise<MusicTrack> {
    const newTrack = await this.musicTrackService.create(file, queryRunner)
    return this.upsertMusicTrack(file, newTrack, null, queryRunner)
  }

  /**
   * Re-indexes a music track that was previously indexed.
   *
   * Preserves the existing track ID. Detects which metadata fields actually
   * changed and only runs the pipeline stages that are affected by those
   * changes.
   */
  async updateMusicTrackEntities(file: File, existingTrack: MusicTrack, queryRunner?: QueryRunner): Promise<MusicTrack> {
    return this.upsertMusicTrack(file, existingTrack, existingTrack, queryRunner)
  }

  /**
   * Core implementation shared by index and update paths.
   *
   * When `existingTrack` is null this is a first-time index: all pipeline
   * stages run unconditionally. When `existingTrack` is provided this is an
   * update: metadata is diffed against the stored values and only the stages
   * that correspond to changed fields are re-run. If nothing changed at all,
   * the function returns the existing track without writing to the database.
   */
  private async upsertMusicTrack(
    file: File,
    track: MusicTrack,
    existingTrack: MusicTrack | null,
    queryRunner?: QueryRunner,
  ): Promise<MusicTrack> {
    const isUpdate = existingTrack !== null

    // Load existing track with all relations we might need as fallbacks
    let loadedExistingTrack: MusicTrack | null = null
    if (isUpdate) {
      loadedExistingTrack = await queryRunner.manager.findOne(MusicTrack, {
        where: { id: track.id },
        relations: { artists: true, release: { artist: true } },
      })
    }

    // Build all fresh metadata rows in memory (no DB write yet)
    const embeddedRows = await this.buildEmbeddedMetadataRows(file, track)
    const fsStatRows   = this.buildFsStatMetadataRows(file, track)
    const fsStructRows = this.buildFolderStructureMetadataRows(file, track)
    const allNewRows   = [...embeddedRows, ...fsStatRows, ...fsStructRows]

    // On update: diff against stored metadata and skip entirely if nothing changed
    let runArtists = true
    let runRelease = true
    let runGenres  = true
    let runScalars = true

    if (isUpdate) {
      const oldRows = await queryRunner.manager.find(MusicTrackMetadata, {
        where: { track: { id: track.id } },
      })
      const oldSnapshot = buildMetadataSnapshot(oldRows as MusicTrackMetadata[])
      const newSnapshot = buildMetadataSnapshot(allNewRows as MusicTrackMetadata[])
      const diff = diffMetadataSnapshots(oldSnapshot, newSnapshot)

      if (!diff.anyChanged) {
        return loadedExistingTrack
      }

      runArtists = diff.artistChanged
      runRelease = diff.releaseChanged
      runGenres  = diff.genreChanged
      runScalars = diff.scalarChanged
    }

    // Replace stored metadata rows with the fresh set
    if (isUpdate) {
      await queryRunner.manager.delete(MusicTrackMetadata, { track: { id: track.id } })
    }
    await this.saveMetadataRows(allNewRows, queryRunner)

    // Resolve artists
    let trackArtists: MusicArtist[] = loadedExistingTrack?.artists ?? []
    let releaseArtist: MusicArtist | null = loadedExistingTrack?.release?.artist ?? null
    let newArtists: MusicArtist[] = []

    if (runArtists) {
      const result = await this.maybeCreateArtists(embeddedRows, fsStructRows, queryRunner)
      trackArtists  = result.trackArtists
      releaseArtist = result.releaseArtist
      newArtists    = result.newArtists
    }

    // Resolve genres
    let genres: MusicGenre[] = []
    let newGenres: MusicGenre[] = []

    if (runGenres) {
      const result = await this.maybeCreateGenres(embeddedRows, queryRunner)
      genres    = result.genres
      newGenres = result.newGenres
    }

    // Resolve release
    let release: MusicRelease | null = loadedExistingTrack?.release ?? null
    let releaseCreated = false
    let releaseUpdated = false

    if (runRelease) {
      const result = await this.maybeCreateRelease(
        file,
        track,
        embeddedRows,
        fsStructRows,
        releaseArtist,
        trackArtists,
        genres,
        queryRunner,
      )
      release            = result.release
      releaseCreated     = result.created
      releaseUpdated     = result.updated
      newArtists         = [...newArtists, ...result.newArtists]
    }

    // Save scalar and relation updates to the MusicTrack row
    if (runScalars || runArtists || runRelease) {
      const payload: Partial<MusicTrack> & { id: number } = { id: track.id }

      if (runScalars) {
        const trackTitle = (
          embeddedRows.find((r) => r.metaKey === 'title')?.metaValue
          || fsStructRows.find((r) => r.metaKey === 'trackName')?.metaValue
          || IndexingFallbacks.UNKNOWN_TRACK
        ) as string

        payload.title       = trackTitle
        payload.sortTitle   = sortableString(trackTitle)
        payload.trackNumber = this.determineTrackNumber(embeddedRows, fsStructRows)
        payload.discNumber  = this.determineDiscNumber(embeddedRows, fsStructRows)
        payload.duration    = Number(embeddedRows.find((r) => r.metaKey === 'duration')?.metaValue) || null
        payload.bitrate     = Number(embeddedRows.find((r) => r.metaKey === 'bitrate')?.metaValue)  || null
      }

      if (runArtists) {
        payload.artists = trackArtists
      }

      if (runRelease) {
        payload.release = release
      }

      await queryRunner.manager.save(MusicTrack, payload)
    }

    // Fetch the fully populated track
    const musicTrack = await this.musicTrackRepository.findOne({
      where: { musicTrackId: track.musicTrackId },
      relations: { artists: true, release: true },
    })

    // Emit public events for any side-effect entities
    for (const artist of newArtists) {
      this.eventService.emitPublic(IndexingEvents.MUSIC_ARTIST_ADDED, artist as unknown as Record<string, unknown>)
    }

    for (const genre of newGenres) {
      this.eventService.emitPublic(IndexingEvents.MUSIC_GENRE_ADDED, genre as unknown as Record<string, unknown>)
    }

    if (releaseCreated) {
      this.eventService.emitPublic(IndexingEvents.MUSIC_RELEASE_ADDED, release as unknown as Record<string, unknown>)
    } else if (releaseUpdated) {
      this.eventService.emitPublic(IndexingEvents.MUSIC_RELEASE_UPDATED, release as unknown as Record<string, unknown>)
    }

    if (isUpdate) {
      this.eventService.emitPrivate(IndexingEvents.MUSIC_TRACK_UPDATED, musicTrack as unknown as Record<string, unknown>)
    } else {
      this.eventService.emitPrivate(IndexingEvents.MUSIC_TRACK_ADDED, musicTrack as unknown as Record<string, unknown>)
    }

    return musicTrack
  }

  // ---------------------------------------------------------------------------
  // Metadata row builders
  // ---------------------------------------------------------------------------

  /**
   * Reads the embedded metadata in the file and builds MusicTrackMetadata row
   * shapes. Does not write to the database.
   */
  private async buildEmbeddedMetadataRows(file: File, track: MusicTrack): Promise<Partial<MusicTrackMetadata>[]> {
    let metadataToSave: Record<string, unknown>

    if (envVar('KIOSK_MODE', false)) {
      metadataToSave = buildKioskEmbeddedMetadata(file.absolutePath)
    } else {
      const metadata = await readEmbeddedMusicMetadata(file.absolutePath)

      if (!metadata?.common && !metadata?.format) {
        return []
      }

      metadataToSave = {
        ...metadata.common,
        ...metadata.format,
      }

      // contains binary data, cannot be serialized
      if ('picture' in metadataToSave) {
        delete metadataToSave.picture
      }
    }

    return Object.entries(metadataToSave).map(([metadataKey, metadataValue]) => ({
      track,
      metadataType: getMetadataType(metadataValue),
      metadataFormat: 'embedded',
      metaKey: metadataKey,
      metaValue: serializeMetadataValue(metadataValue),
    } as Partial<MusicTrackMetadata>))
  }

  /**
   * Reads filesystem stat metadata and builds MusicTrackMetadata row shapes.
   * Does not write to the database.
   */
  private buildFsStatMetadataRows(file: File, track: MusicTrack): Partial<MusicTrackMetadata>[] {
    const fileStat = envVar('KIOSK_MODE', false)
      ? buildKioskFileStatMetadata()
      : getTrustedValuesFromFileStats(file.absolutePath)

    if (!fileStat) {
      return []
    }

    return Object.entries(fileStat).map(([metadataKey, metadataValue]) => ({
      track,
      metadataType: 'string',
      metadataFormat: 'fs-stat',
      metaKey: metadataKey,
      metaValue: serializeMetadataValue(metadataValue),
    } as Partial<MusicTrackMetadata>))
  }

  /**
   * Parses the folder structure of the file path and builds MusicTrackMetadata
   * row shapes. Does not write to the database.
   */
  private buildFolderStructureMetadataRows(file: File, track: MusicTrack): Partial<MusicTrackMetadata>[] {
    const fileStructureMetadata: MusicFileSystemStructureMetadata = envVar('KIOSK_MODE', false)
      ? buildKioskFolderStructureMetadata(file.absolutePath) as MusicFileSystemStructureMetadata
      : findFolderStructureMetadata(file.absolutePath)

    if (!fileStructureMetadata) {
      return []
    }

    return Object.entries(fileStructureMetadata).map(([metadataKey, metadataValue]) => ({
      track,
      metadataType: 'string',
      metadataFormat: 'fs-structure',
      metaKey: metadataKey,
      metaValue: serializeMetadataValue(metadataValue),
    } as Partial<MusicTrackMetadata>))
  }

  /**
   * Saves a set of metadata rows to the database.
   */
  private async saveMetadataRows(
    rows: Partial<MusicTrackMetadata>[],
    queryRunner?: QueryRunner,
  ): Promise<MusicTrackMetadata[]> {
    if (!rows.length) {
      return []
    }

    try {
      if (queryRunner) {
        return await queryRunner.manager.save(MusicTrackMetadata, rows)
      } else {
        return await this.musicTrackMetadataRepository.save(rows)
      }
    } catch (error) {
      Logger.error('Could not save metadata rows', 'Indexing')
      Logger.error(error)
      return []
    }
  }

  // ---------------------------------------------------------------------------
  // Artist / release / genre pipeline
  // ---------------------------------------------------------------------------

  /**
   * Creates artist entities only if we need to. Returns both the track-level
   * artists and the release-level artist separately, since they have different
   * attribution semantics. Also returns any artists that were newly created.
   */
  private async maybeCreateArtists(
    embeddedMetadata: Partial<MusicTrackMetadata>[],
    fsMetadata: Partial<MusicTrackMetadata>[],
    queryRunner?: QueryRunner,
  ): Promise<{ trackArtists: MusicArtist[], releaseArtist: MusicArtist, newArtists: MusicArtist[] }> {
    const newArtists: MusicArtist[] = []
    const artist = await this.findOrCreateArtist(this.determineReleaseArtist(embeddedMetadata, fsMetadata), newArtists, queryRunner)

    // A compilation without an album artist tag belongs to Various Artists, not to the artist of its first track
    const releaseArtist = this.isCompilationAlbum(embeddedMetadata) && !this.findAlbumArtistTag(embeddedMetadata)
      ? await this.findOrCreateArtist(VARIOUS_ARTISTS, newArtists, queryRunner)
      : artist

    return { trackArtists: [artist], releaseArtist, newArtists }
  }

  /**
   * Finds an artist by name, or creates it and adds it to `newArtists`.
   */
  private async findOrCreateArtist(name: string, newArtists: MusicArtist[], queryRunner?: QueryRunner): Promise<MusicArtist> {
    const existing = await this.musicArtistService.getByName(name)

    if (existing) {
      return existing
    }

    const artist = await this.musicArtistService.create(name, queryRunner)
    newArtists.push(artist)

    return artist
  }

  /**
   * Finds the release a track belongs to, or creates it. Returns the release, whether it was newly created, whether
   * an existing release changed, and any artists that were newly created.
   *
   * A track with an album tag first looks for a release in its own release folder (disc folders folded in), then in a
   * sibling folder for a disc with a subtitle, and then for a release with the same title and artist elsewhere. That
   * last one must share the year, so same-named albums in different folders and years stay apart.
   */
  private async maybeCreateRelease(
    file: File,
    track: MusicTrack,
    embeddedMetadata: Partial<MusicTrackMetadata>[],
    fsMetadata: Partial<MusicTrackMetadata>[],
    releaseArtist: MusicArtist,
    trackArtists: MusicArtist[],
    genres: MusicGenre[],
    queryRunner?: QueryRunner,
  ): Promise<{ release: MusicRelease | null, created: boolean, updated: boolean, newArtists: MusicArtist[] }> {
    const manager      = queryRunner?.manager ?? this.dataSource.manager
    const releaseTitle = this.determineReleaseTitle(embeddedMetadata, fsMetadata)
    const releaseType  = this.determineReleaseType(embeddedMetadata)
    const identity     = this.buildReleaseTrackIdentity(embeddedMetadata, fsMetadata)
    const folder       = file.relativePath ? findReleaseFolder(file.relativePath) : ''
    const hasAlbumTag  = embeddedMetadata.some((m) => (m.metaKey === 'album' || m.metaKey === 'albumsort') && m.metaValue)
    const newArtists: MusicArtist[] = []

    let found: { release: MusicRelease, match: ReleaseMatch } | null = null

    if (hasAlbumTag && folder) {
      found = await this.findReleaseInFolders(identity, folder, track.id, manager)
    }

    if (!found) {
      const release = await this.findReleaseByName(releaseTitle, releaseArtist, identity, folder, track.id, manager)
      found = release ? { release, match: null } : null
    }

    if (!found) {
      const release = await this.musicReleaseService.create(
        releaseTitle,
        releaseArtist,
        [releaseArtist],
        genres,
        releaseType,
        queryRunner,
      )

      await this.addReleaseFolder(release, folder, manager)

      return { release, created: true, updated: false, newArtists }
    }

    const { release, match } = found
    let updated = false

    if (!release.releaseType && releaseType) {
      await this.musicReleaseService.updateReleaseType(release.id, releaseType, queryRunner)
      release.releaseType = releaseType
      updated = true
    }

    await this.addReleaseFolder(release, folder, manager)

    if (match === 'disc-subtitle') {
      const title = commonReleaseTitle(release.title, identity.album)

      if (title !== release.title) {
        await manager.update(MusicRelease, release.id, { title, sortTitle: sortableString(title) })
        release.title = title
        release.sortTitle = sortableString(title)
        updated = true
      }
    }

    if (match && releaseArtist?.name !== VARIOUS_ARTISTS) {
      const artist = await this.determineMajorityReleaseArtist(release, track.id, trackArtists, newArtists, manager, queryRunner)

      if (artist.id !== release.artist?.id) {
        await manager.save(MusicRelease, { id: release.id, artist, artists: [artist] })
        release.artist = artist
        release.artists = [artist]
        updated = true
      }
    }

    return { release, created: false, updated, newArtists }
  }

  /**
   * Looks for the release of a track among the releases with tracks in its release folder, and then, for a disc of a
   * multi-disc release, in the sibling folders.
   */
  private async findReleaseInFolders(
    identity: ReleaseTrackIdentity,
    folder: string,
    trackId: number,
    manager: EntityManager,
  ): Promise<{ release: MusicRelease, match: ReleaseMatch } | null> {
    const inFolder = await this.findReleaseFolderRows(manager, '=', folder)
    const inFolderIdentities = await this.loadReleaseTrackIdentities(inFolder.map((row) => row.releaseId), trackId, manager)

    for (const { releaseId } of inFolder) {
      const match = matchRelease(identity, inFolderIdentities.get(releaseId) ?? [], true)
      if (match) return { release: await this.loadRelease(releaseId, manager), match }
    }

    const parent = folder.slice(0, folder.lastIndexOf(path.sep))

    if (!parent || !identity.discTotal || identity.discTotal < 2) {
      return null
    }

    // LIKE is case-insensitive in SQLite and treats `_` and `%` in folder names as wildcards, so siblings are re-checked
    const siblings = (await this.findReleaseFolderRows(manager, 'LIKE', `${parent}${path.sep}%`)).filter(({ folder: value }) => (
      value !== folder && value.slice(0, value.lastIndexOf(path.sep)) === parent
    ))
    const siblingIdentities = await this.loadReleaseTrackIdentities(siblings.map((row) => row.releaseId), trackId, manager)

    for (const { releaseId } of siblings) {
      const match = matchRelease(identity, siblingIdentities.get(releaseId) ?? [], false)
      if (match === 'disc-subtitle') return { release: await this.loadRelease(releaseId, manager), match }
    }

    return null
  }

  /**
   * The release folder rows whose folder equals or is LIKE a value, in the order they were recorded.
   */
  private async findReleaseFolderRows(
    manager: EntityManager,
    operator: '=' | 'LIKE',
    value: string,
  ): Promise<{ releaseId: number, folder: string }[]> {
    const rows: { releaseId: number, folder: unknown }[] = await manager.createQueryBuilder(MusicReleaseMetadata, 'folder')
      .innerJoin('folder.release', 'release')
      .select('release.id', 'releaseId')
      .addSelect('folder.metaValue', 'folder')
      .where('folder.metaKey = :metaKey', { metaKey: RELEASE_FOLDER_KEY })
      .andWhere(`folder.metaValue ${operator} :value`, { value })
      .orderBy('folder.id', 'ASC')
      .getRawMany()

    return rows.map((row) => ({ releaseId: Number(row.releaseId), folder: String(row.folder) }))
  }

  /**
   * A release with its artist, as a candidate that matched.
   */
  private async loadRelease(releaseId: number, manager: EntityManager): Promise<MusicRelease> {
    return manager.findOne(MusicRelease, { where: { id: releaseId }, relations: { artist: true } })
  }

  /**
   * Looks for a release with the same title and artist. One in another folder must share the year.
   */
  private async findReleaseByName(
    title: string,
    artist: MusicArtist,
    identity: ReleaseTrackIdentity,
    folder: string,
    trackId: number,
    manager: EntityManager,
  ): Promise<MusicRelease | null> {
    const candidates = await manager.find(MusicRelease, {
      where: { title, artists: { name: artist?.name } },
      relations: { artist: true, metadata: true },
      order: { id: 'ASC' },
    })

    const inFolder = (release: MusicRelease) => release.metadata?.some((m) => (
      m.metaKey === RELEASE_FOLDER_KEY && String(m.metaValue) === folder
    ))

    if (!candidates.length || !identity.year || inFolder(candidates[0])) {
      return candidates[0] ?? null
    }

    const identities = await this.loadReleaseTrackIdentities(candidates.map((release) => release.id), trackId, manager)

    for (const release of candidates) {
      if (inFolder(release)) {
        return release
      }

      const years = (identities.get(release.id) ?? []).map((t) => t.year).filter(Boolean)

      if (!years.length || years.includes(identity.year)) {
        return release
      }
    }

    return null
  }

  /**
   * The artist of a release once a track joins it: the track artist of more than half of its tracks, else Various
   * Artists. A release whose tracks all carry one album artist tag keeps that artist, because those tracks are credited
   * to it.
   */
  private async determineMajorityReleaseArtist(
    release: MusicRelease,
    trackId: number,
    trackArtists: MusicArtist[],
    newArtists: MusicArtist[],
    manager: EntityManager,
    queryRunner?: QueryRunner,
  ): Promise<MusicArtist> {
    const rows: { id: number, count: string | number }[] = await manager.createQueryBuilder(MusicTrack, 'track')
      .innerJoin('track.release', 'release')
      .innerJoin('track.artists', 'artist')
      .select('artist.id', 'id')
      .addSelect('COUNT(track.id)', 'count')
      .where('release.id = :releaseId', { releaseId: release.id })
      .andWhere('track.id != :trackId', { trackId })
      .groupBy('artist.id')
      .getRawMany()

    const counts = new Map<number, number>(rows.map((row) => [Number(row.id), Number(row.count)]))
    for (const artist of trackArtists) {
      counts.set(artist.id, (counts.get(artist.id) ?? 0) + 1)
    }

    const winner = releaseArtistByMajority(new Map([...counts].map(([id, count]) => [String(id), count])))

    if (winner === VARIOUS_ARTISTS) {
      return this.findOrCreateArtist(VARIOUS_ARTISTS, newArtists, queryRunner)
    }

    return trackArtists.find((artist) => artist.id === Number(winner))
      ?? await manager.findOne(MusicArtist, { where: { id: Number(winner) } })
  }

  /**
   * Records that a release has tracks in a folder.
   */
  private async addReleaseFolder(release: MusicRelease, folder: string, manager: EntityManager): Promise<void> {
    if (!folder) {
      return
    }

    const exists = await manager.count(MusicReleaseMetadata, {
      where: { release: { id: release.id }, metaKey: RELEASE_FOLDER_KEY, metaValue: folder },
    })

    if (!exists) {
      await manager.save(MusicReleaseMetadata, {
        release: { id: release.id },
        metadataType: 'string',
        metadataFormat: 'fs-structure',
        metaKey: RELEASE_FOLDER_KEY,
        metaValue: folder,
      } as Partial<MusicReleaseMetadata>)
    }
  }

  /**
   * What the tracks already in each release say about it, leaving out the track being indexed. Reads raw rows, because
   * a folder can hold a thousand releases, and hydrates the values the way an entity would be.
   */
  private async loadReleaseTrackIdentities(
    releaseIds: number[],
    trackId: number,
    manager: EntityManager,
  ): Promise<Map<number, ReleaseTrackIdentity[]>> {
    const metadata = manager.connection.getMetadata(MusicTrackMetadata)
    const columns = ['metadataType', 'metadataFormat', 'metaKey', 'metaValue'] as const
    const byRelease = new Map<number, Map<number, Partial<MusicTrackMetadata>[]>>()

    for (let i = 0; i < releaseIds.length; i += RELEASE_ID_CHUNK) {
      const rows: Record<string, unknown>[] = await manager.createQueryBuilder(MusicTrackMetadata, 'metadata')
        .innerJoin('metadata.track', 'track')
        .innerJoin('track.release', 'release')
        .select('release.id', 'releaseId')
        .addSelect('track.id', 'trackId')
        .addSelect(columns.map((column) => `metadata.${column}`))
        .where('release.id IN (:...releaseIds)', { releaseIds: releaseIds.slice(i, i + RELEASE_ID_CHUNK) })
        .andWhere('track.id != :trackId', { trackId })
        .andWhere('metadata.metaKey IN (:...keys)', { keys: RELEASE_IDENTITY_KEYS })
        .orderBy('metadata.id', 'ASC')
        .getRawMany()

      for (const row of rows) {
        const entity = Object.fromEntries(columns.map((column) => {
          const columnMetadata = metadata.findColumnWithPropertyName(column)
          const value = row[`metadata_${columnMetadata.databaseName}`]
          return [column, manager.connection.driver.prepareHydratedValue(value, columnMetadata)]
        })) as Partial<MusicTrackMetadata>

        const tracks = byRelease.get(Number(row.releaseId)) ?? new Map<number, Partial<MusicTrackMetadata>[]>()
        byRelease.set(Number(row.releaseId), tracks)
        tracks.set(Number(row.trackId), [...(tracks.get(Number(row.trackId)) ?? []), entity])
      }
    }

    return new Map([...byRelease].map(([releaseId, tracks]) => [
      releaseId,
      [...tracks.values()].map((trackRows) => this.buildReleaseTrackIdentity(
        trackRows.filter((row) => row.metadataFormat === 'embedded'),
        trackRows.filter((row) => row.metadataFormat === 'fs-structure'),
      )),
    ]))
  }

  /**
   * What a track's metadata says about the release it belongs to.
   */
  buildReleaseTrackIdentity(
    embeddedMetadata: Partial<MusicTrackMetadata>[],
    fsMetadata: Partial<MusicTrackMetadata>[],
  ): ReleaseTrackIdentity {
    const year = Number(embeddedMetadata.find((m) => m.metaKey === 'year')?.metaValue)
      || Number(String(embeddedMetadata.find((m) => m.metaKey === 'date')?.metaValue ?? '').slice(0, 4))
      || null

    return {
      album: this.determineReleaseTitle(embeddedMetadata, fsMetadata),
      disc: this.determineDiscNumber(embeddedMetadata, fsMetadata),
      discTotal: this.parseNumberOf(embeddedMetadata.find((m) => m.metaKey === 'disk' || m.metaKey === 'disc'))?.of ?? null,
      year,
      albumArtist: this.findAlbumArtistTag(embeddedMetadata),
    }
  }

  /**
   * The album artist tag, if the track has one.
   */
  private findAlbumArtistTag(embeddedMetadata: Partial<MusicTrackMetadata>[]): string | null {
    return tagText(embeddedMetadata.find((m) => m.metaKey === 'albumartist')?.metaValue)
      || tagText(embeddedMetadata.find((m) => m.metaKey === 'albumartistsort')?.metaValue)
      || null
  }

  /**
   * Parses a `{ no, of }` tag such as `track` or `disk`.
   */
  private parseNumberOf(row?: Partial<MusicTrackMetadata>): { no?: number | null, of?: number | null } | null {
    if (row?.metadataType !== 'object') {
      return null
    }

    try {
      return JSON.parse(row.metaValue)
    } catch {
      return null
    }
  }

  /**
   * Creates genre entities only if we need to. Returns all genres and any that
   * were newly created.
   */
  private async maybeCreateGenres(
    embeddedMetadata: Partial<MusicTrackMetadata>[],
    queryRunner?: QueryRunner,
  ): Promise<{ genres: MusicGenre[], newGenres: MusicGenre[] }> {
    const genreNames  = this.determineGenres(embeddedMetadata)
    const genres: MusicGenre[]    = []
    const newGenres: MusicGenre[] = []

    for (const name of genreNames) {
      const exists = await this.musicGenreService.getByName(name)
      if (exists) {
        genres.push(exists)
      } else {
        const created = await this.musicGenreService.create(name, queryRunner)
        genres.push(created)
        newGenres.push(created)
      }
    }

    return { genres, newGenres }
  }

  // ---------------------------------------------------------------------------
  // Metadata analysis helpers
  // ---------------------------------------------------------------------------

  /**
   * Analyzes all the given metadata to determine the proper release name. A disc marker at the
   * end of the name is dropped, so `Album (CD1)` and `Album (CD2)` are one release.
   */
  determineReleaseTitle(embeddedMetadata?: Partial<MusicTrackMetadata>[], fsMetadata?: Partial<MusicTrackMetadata>[]): string | null {
    const album = tagText(embeddedMetadata.find((metadata) => metadata?.metaKey === 'album')?.metaValue)
    if (album) return splitDiscMarker(album).name

    const albumSort = tagText(embeddedMetadata.find((metadata) => metadata?.metaKey === 'albumsort')?.metaValue)
    if (albumSort) return splitDiscMarker(albumSort).name

    const fsReleaseName = tagText(fsMetadata.find((metadata) => metadata?.metaKey === 'releaseName')?.metaValue)
    if (fsReleaseName) return splitDiscMarker(fsReleaseName).name

    return IndexingFallbacks.UNKNOWN_RELEASE
  }

  /**
   * Determines the release type from embedded metadata.
   *
   * Priority:
   *   1. RELEASETYPE tag (MusicBrainz-aware taggers, e.g. Picard, beets)
   *   2. COMPILATION flag / "Various Artists" albumartist convention
   *
   * When RELEASETYPE is a multi-value list (e.g. "album; live"), the first
   * value is used. Returns null when no signal is present.
   */
  determineReleaseType(embeddedMetadata: Partial<MusicTrackMetadata>[]): ReleaseType | null {
    const releaseTypeRaw = embeddedMetadata.find((m) => m.metaKey === 'releasetype')?.metaValue

    if (releaseTypeRaw) {
      const primary = releaseTypeRaw.split(/[;,]/)[0].trim().toLowerCase()
      const match = Object.values(ReleaseType).find((v) => v === primary)
      if (match) return match
    }

    if (this.isCompilationAlbum(embeddedMetadata)) {
      return ReleaseType.COMPILATION
    }

    return null
  }

  /**
   * Returns true when the track belongs to a compilation album. Checks the
   * compilation tag first, then falls back to the "Various Artists" convention.
   */
  isCompilationAlbum(embeddedMetadata: Partial<MusicTrackMetadata>[]): boolean {
    const compilation = embeddedMetadata.find((m) => m.metaKey === 'compilation')?.metaValue
    if (compilation === 'true' || compilation === '1') return true

    const albumArtist = embeddedMetadata.find((m) => m.metaKey === 'albumartist')?.metaValue
    if (albumArtist?.toLowerCase() === 'various artists') return true

    return false
  }

  /**
   * Analyzes all given metadata to determine the primary artist of the release.
   * Prioritizes albumartist over artist since this is release-level attribution,
   * not track-level.
   */
  determineReleaseArtist(embeddedMetadata: Partial<MusicTrackMetadata>[], fsMetadata: Partial<MusicTrackMetadata>[]): string {
    const albumArtist = embeddedMetadata.find((m) => m.metaKey === 'albumartist')?.metaValue
    if (albumArtist) return albumArtist

    const albumArtistSort = embeddedMetadata.find((m) => m.metaKey === 'albumartistsort')?.metaValue
    if (albumArtistSort) return albumArtistSort

    const artist = embeddedMetadata.find((m) => m.metaKey === 'artist')?.metaValue
    if (artist) return artist

    const fsArtistName = fsMetadata.find((m) => m.metaKey === 'artistName')?.metaValue
    if (fsArtistName) return fsArtistName

    return IndexingFallbacks.UNKNOWN_ARTIST
  }

  /**
   * Analyzes all the given metadata to find the genres.
   */
  determineGenres(embeddedMetadata?: Partial<MusicTrackMetadata>[]): string[] {
    const genres = embeddedMetadata.find((metadata) => metadata?.metaKey === 'genre')?.metaValue

    if (!genres) {
      return []
    }

    return genres
      .split(',')
      .map((genre) => genre.trim())
      .filter((genre) => !!genre)
  }

  /**
   * Analyzes all given metadata to find the track number. Defaults to 0 if nothing is found.
   */
  determineTrackNumber(embeddedMetadata?: Partial<MusicTrackMetadata>[], fsMetadata?: Partial<MusicTrackMetadata>[]): number {
    const fromEmbeddedMetadata = embeddedMetadata.find((metadata) => metadata?.metaKey === 'track')

    if (fromEmbeddedMetadata?.metadataType === 'object') {
      let parsed: { no?: number } | null = null
      try {
        parsed = JSON.parse(fromEmbeddedMetadata.metaValue)
      } catch {
        /* not valid JSON */
      }
      if (parsed?.no != null) {
        return parsed.no
      }
    }

    const fromFolderStructure = fsMetadata.find((meta) => meta.metaKey === 'trackNumber')?.metaValue

    if (fromFolderStructure) {
      return Number(fromFolderStructure)
    }

    return 0
  }

  /**
   * Analyzes all given metadata to find the disc number: the disc tag, then a disc marker at the
   * end of the album tag, then the folders. Defaults to 1 if nothing is found.
   */
  determineDiscNumber(embeddedMetadata?: Partial<MusicTrackMetadata>[], fsMetadata?: Partial<MusicTrackMetadata>[]): number {
    const fromEmbeddedMetadata = embeddedMetadata.find((metadata) => metadata?.metaKey === 'disk' || metadata?.metaKey === 'disc')

    if (fromEmbeddedMetadata?.metadataType === 'object') {
      let parsed: { no?: number } | null = null
      try {
        parsed = JSON.parse(fromEmbeddedMetadata.metaValue)
      } catch {
        /* not valid JSON */
      }
      if (parsed?.no != null) {
        return parsed.no
      }
    }

    const album = embeddedMetadata.find((metadata) => metadata?.metaKey === 'album')?.metaValue
    const fromAlbumTag = album ? splitDiscMarker(album).disc : null

    if (fromAlbumTag !== null) {
      return fromAlbumTag
    }

    const fromFolderStructure = fsMetadata.find((meta) => meta.metaKey === 'discNumber')?.metaValue

    if (fromFolderStructure) {
      return Number(fromFolderStructure)
    }

    return 1
  }
}
