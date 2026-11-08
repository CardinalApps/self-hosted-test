export enum JobType {
  ALBUM_ART_THUMBNAILS = 'album_art_thumbnails',
  PHOTO_VARIATIONS = 'photo_variations',
  PHOTO_THUMBNAILS = 'photo_thumbnails',
  GENERATE_WAVEFORMS = 'generate_waveforms',
  CLOUD_BACKUP = 'cloud_backup',
  CLOUD_RESTORE = 'cloud_restore',
  CINEMA_ARTWORK_THUMBNAILS = 'cinema_artwork_thumbnails',
  CINEMA_PROVIDER_ARTWORK = 'cinema_provider_artwork',
  VIDEO_PROBE = 'video_probe',
}

/*
 * The job types the dispatcher can actually run — must match the switch in
 * job-task-queue.service.ts. Enum members for features whose processor hasn't shipped yet are
 * deliberately absent, and the API advertises only this list.
 */
export const RUNNABLE_JOB_TYPES: readonly JobType[] = [
  JobType.ALBUM_ART_THUMBNAILS,
  JobType.PHOTO_VARIATIONS,
  JobType.PHOTO_THUMBNAILS,
  JobType.GENERATE_WAVEFORMS,
  JobType.CLOUD_BACKUP,
  JobType.CLOUD_RESTORE,
  JobType.CINEMA_ARTWORK_THUMBNAILS,
  JobType.CINEMA_PROVIDER_ARTWORK,
  JobType.VIDEO_PROBE,
] as const

export enum JobStatus {
  DRAFT = 'draft',
  PREPARING = 'preparing',
  IN_QUEUE = 'in_queue',
  RUNNING = 'running',
  PAUSED = 'paused',
  CANCELED = 'canceled',
  COMPLETED = 'completed',
  ERRORED = 'errored',
}

export enum JobTaskType {
  CREATE_ALBUM_ARTWORK_THUMBNAIL = 'create_album_artwork_thumbnail',
  CREATE_PHOTO_THUMBNAIL = 'create_photo_thumbnail',
  HEIC_TO_JEPG = 'heic_to_jpeg',
  GENERATE_TRACK_WAVEFORM = 'generate_track_waveform',
  UPLOAD_FILE = 'upload_file',
  RESTORE_FILE = 'restore_file',
  CREATE_CINEMA_ARTWORK_THUMBNAIL = 'create_cinema_artwork_thumbnail',
  DOWNLOAD_CINEMA_PROVIDER_ARTWORK = 'download_cinema_provider_artwork',
  PROBE_VIDEO = 'probe_video',
}

export enum JobTaskStatus {
  DRAFT = 'draft',
  IN_QUEUE = 'in_queue',
  RUNNING = 'running',
  PAUSED = 'paused',
  CANCELED = 'canceled',
  COMPLETED = 'completed',
  ERRORED = 'errored',
}

export enum OutputCacheDirectories {
  VARIATIONS = 'photo_variations',
}
