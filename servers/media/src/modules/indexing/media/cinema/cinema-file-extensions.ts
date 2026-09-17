import { SupportedVideoFileExtensions } from '../../../../utils/media'

/*
  The one place the cinema pipeline reads the video extension set from, so the
  scanner glob, the extras-folder probe and the fixtures can never drift apart.
*/
export const VIDEO_FILE_EXTENSIONS = new Set<string>(Object.values(SupportedVideoFileExtensions))

/**
 * The glob brace list for a scan pattern, e.g. `mkv,mp4,m4v,mov,webm`.
 */
export const videoExtensionGlobList = (): string => [...VIDEO_FILE_EXTENSIONS].join()
