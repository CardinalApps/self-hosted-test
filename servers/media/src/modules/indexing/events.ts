export enum IndexingEvents {
  START = `indexing.start`,
  STARTED = `indexing.started`,
  PAUSED = `indexing.paused`,
  RESUMED = `indexing.resumed`,
  STOPPED = `indexing.stopped`,
  SCAN_STARTED = `indexing.scan_started`,
  FILES_FOUND = `indexing.files_found`,
  FILE_INDEXED = `indexing.file_indexed`,
  FILE_SKIPPED = `indexing.file_skipped`,
  FILE_UPDATED = `indexing.file_updated`,
  FILE_ERRORED = `indexing.file_errored`,
  SCAN_COMPLETED = `indexing.scan_completed`,
  PHOTO_ADDED = `indexing.photo_added`,
  PHOTO_UPDATED = `indexing.photo_updated`,
  MUSIC_TRACK_ADDED = `indexing.music_track_added`,
  MUSIC_TRACK_UPDATED = `indexing.music_track_updated`,
  MUSIC_ARTIST_ADDED = `indexing.music_artist_added`,
  MUSIC_ARTIST_UPDATED = `indexing.music_artist_updated`,
  MUSIC_RELEASE_ADDED = `indexing.music_release_added`,
  MUSIC_RELEASE_UPDATED = `indexing.music_release_updated`,
  MUSIC_GENRE_ADDED = `indexing.music_genre_added`,
  VIDEO_ADDED = `indexing.video_added`,
  VIDEO_UPDATED = `indexing.video_updated`,
  MOVIE_ADDED = `indexing.movie_added`,
  MOVIE_UPDATED = `indexing.movie_updated`,
  TV_SHOW_ADDED = `indexing.tv_show_added`,
  TV_SHOW_UPDATED = `indexing.tv_show_updated`,
  TV_EPISODE_ADDED = `indexing.tv_episode_added`,
  TV_EPISODE_UPDATED = `indexing.tv_episode_updated`,
  CURRENT_PROGRESS = `indexing.current_progress`,
  COMPLETED = `indexing.completed`,
}

export type IndexingStartedPayload = {
  runId: string,
  startedAt: number,
}

export type ScannerStartedPayload = {
  runId: string,
}

export type ScannerFoundFilesPayload = {
  filesFound: number,
}

export interface ScannerCompletedPayload {
  runId: string,
  numFound: number,
  musicFound: number,
  photosFound: number,
  moviesFound: number,
  tvFound: number,
}
