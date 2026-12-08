import * as path from 'path'

const DVD_FOLDER = /^video_ts$/i

// The menu (`VIDEO_TS.VOB`) and title set parts (`VTS_01_0.VOB`, `VTS_01_1.VOB`, …) of a DVD
const DVD_FILE = /^(?:video_ts|vts_\d{2}_\d+)\.vob$/i

/**
 * The folder of the DVD a VOB belongs to: its `VIDEO_TS` folder below the library
 * root, or the folder holding DVD-named VOBs that were copied out of one. Null for
 * a VOB that is a video on its own.
 */
export function dvdFolderOf(absolutePath: string, libraryRoot: string): string | null {
  if (path.extname(absolutePath).toLowerCase() !== '.vob') {
    return null
  }

  const relative = path.relative(libraryRoot, path.dirname(absolutePath))

  if (relative && !relative.startsWith('..')) {
    const segments = relative.split(path.sep)
    const index = segments.findIndex((segment) => DVD_FOLDER.test(segment.trim()))

    if (index !== -1) {
      return path.join(libraryRoot, ...segments.slice(0, index + 1))
    }
  }

  return DVD_FILE.test(path.basename(absolutePath)) ? path.dirname(absolutePath) : null
}
