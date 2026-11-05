import * as path from 'path'

/*
  Folders that NAS operating systems, desktop file managers and file systems keep inside a share:
  recycle bins, snapshots and thumbnail caches. They hold copies of media, never media of their own.
*/
const SYSTEM_FOLDER_NAMES = new Set([
  '#recycle',
  '#snapshot',
  '@eadir',
  '@recycle',
  '@recently-snapshot',
  '$recycle.bin',
  'system volume information',
  'lost+found',
])

/**
 * Whether a folder or file name is one the scanner never looks inside, or at. Hidden names cover
 * `.Trash-1000`, `.@__thumb` and the `._` resource forks macOS leaves on shares, while names that
 * open with an ellipsis, like `...And Justice for All`, are not hidden.
 */
export function isSystemName(name: string): boolean {
  return /^\.[^.]/.test(name) || SYSTEM_FOLDER_NAMES.has(name.toLowerCase())
}

/**
 * Whether any folder or the file name below the library root is a system name. Folders above
 * the root are the owner's business, so a library at `~/.media/music` still indexes.
 */
export function isInSystemFolder(absolutePath: string, libraryRoot: string): boolean {
  const relative = path.relative(libraryRoot, absolutePath)

  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
    return false
  }

  return relative.split(path.sep).some(isSystemName)
}
