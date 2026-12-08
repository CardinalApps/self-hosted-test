export enum RunType {
  QUICK = 'quick',
  FULL = 'full',
}

export enum StateChangeAction {
  PAUSE = 'pause',
  RESUME = 'resume',
  STOP = 'stop',
}

export enum RunStates {
  NOT_STARTED = 'not_started',
  STARTED = 'started',
  STOPPED_BY_USER = 'stopped_by_user',
  COMPLETED = 'completed',
}

export enum IndexingStates {
  IDLE = 'idle',
  INDEXING = 'indexing',
  PAUSED = 'paused',
}

export enum FileOnDiskIndexingOperation {
  ADD = 'add',
  UPDATE = 'update',
  SKIP = 'skip',
}

export enum IndexingFallbacks {
  UNKNOWN_ARTIST = 'Unknown Artist',
  UNKNOWN_RELEASE = 'Unknown Album',
  UNKNOWN_TRACK = 'Unknown Track',
}

export enum RunLogEvent {
  RUN_STARTED = 'run_started',
  FILE_INDEXED = 'file_indexed',
  FILE_UPDATED = 'file_updated',
  FILE_SKIPPED = 'file_skipped',
  FILE_DELETED = 'file_deleted',
  FILE_ERRORED = 'file_errored',
  RUN_NO_CHANGE = 'run_no_change',
  SCAN_RECOVERED = 'scan_recovered',
  SCAN_INCOMPLETE = 'scan_incomplete',
  FILE_UNSORTED = 'file_unsorted',
  CINEMA_NAME_SUSPECT = 'cinema_name_suspect',
  CINEMA_NAME_MISMATCH = 'cinema_name_mismatch',
  DVD_FOLDER_NOT_INDEXED = 'dvd_folder_not_indexed',
}
