import { IndexingStates, RunLogEvent, RunType } from './enums'
import { RunLogDiff } from './entities/run-log.entity'
import { MediaType } from '../../utils/media'
import { User } from '../user/user.entity'
import { Run } from './entities/run.entity'

export type RunWithCounts = Run & {
  indexed: number,
  deleted: number,
  skipped: number,
}

export type NewRunOptions = {
  user: Partial<User>,
  runType: RunType,
  mediaTypes: {
    [key in MediaType]: boolean
  }
}

export type InMemoryRunMediaCounts = {
  found: string[], // kept as array to drive the scanner queue
  indexed: number,
  added: number,
  skipped: number,
  errored: number,
}

/**
 * The shape of a run while actively running and using in-memory storage.
 */
export type InMemoryRun = {
  runId: string,
  user: Partial<User>,
  startedAt: number,
  options: NewRunOptions,
  music: InMemoryRunMediaCounts,
  photos: InMemoryRunMediaCounts,
  movies: InMemoryRunMediaCounts,
  tv: InMemoryRunMediaCounts,
}

/**
 * The run options clients see: the user who started the run stays on the server.
 */
export type PublicRunOptions = Omit<NewRunOptions, 'user'>

/**
 * The public shape of an active run, as returned to clients.
 */
export type InMemoryRunPublic = {
  runId: string,
  startedAt: number,
  options: PublicRunOptions,
  music: {
    found: number,
    indexed: number,
    added: number,
    skipped: number,
    errored: number,
  },
  photos: {
    found: number,
    indexed: number,
    added: number,
    skipped: number,
    errored: number,
  },
  movies: {
    found: number,
    indexed: number,
    added: number,
    skipped: number,
    errored: number,
  },
  tv: {
    found: number,
    indexed: number,
    added: number,
    skipped: number,
    errored: number,
  },
}

/**
 * Queue items for the main indexing operation.
 */
export type FileToIndexInQueue = {
  path: string,
  mediaType: MediaType,
}

/**
 * What is returned to the client apps when they request the state of indexing.
 */
export type GETIndexStateResponse = {
  state: IndexingStates,
  [key: string]: unknown,
}

export type MusicMetadataSource = 'embedded' | 'fs-stat' | 'fs-structure'

/**
 * All of the things that can be derived from a music file's folder structure.
 * Strings are used for easy SQLite compatability.
 */
export type MusicFileSystemStructureMetadata = {
  trackName?: string,
  trackNumber?: number,
  releaseName?: string,
  releaseYear?: number,
  artistName?: string,
  discNumber?: number,
}

export type MetadataNumberOf = {
  no: number,
  of: number,
}

/**
 * One thing the cinema grammar wants the run log to say about a file. The
 * indexing service writes these rows after the file's transaction commits.
 */
export type CinemaIndexNote = {
  event: RunLogEvent,
  reason: string,
}

/**
 * What the cinema indexer reports back about one file.
 */
export type CinemaIndexResult = {
  changed: boolean,
  notes: CinemaIndexNote[],
  diff?: RunLogDiff,
}

/**
 * All of the things that can be derived from a cinema file's folder structure.
 * Strings are used for easy SQLite compatability, exactly as music does.
 */
export type CinemaFileSystemStructureMetadata = {
  role?: string,
  title?: string,
  year?: number,
  edition?: string,
  partNumber?: number,
  versionLabel?: string,
  extraType?: string,
  extraTitle?: string,
  showTitle?: string,
  showYear?: number,
  showYearHint?: number,
  seasonNumber?: number,
  episodeNumber?: number,
  episodeEndNumber?: number,
  episodeTitle?: string,
  imdbId?: string,
  tmdbId?: string,
  tvdbId?: string,
  itemFolder?: string,
  seasonFolder?: string,
  showFolder?: string,
}
