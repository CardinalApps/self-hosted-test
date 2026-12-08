import * as path from 'path'

const SAMPLE_FOLDER = /^samples?$/i

// `-sample`, `.sample`, `_sample` at the end, never ` Sample`, which ends a title like `The Sample`
const SAMPLE_STEM = /(?:^|[-._])sample$/i

/**
 * True for the short sample clip a release ships beside its video: a file in a
 * `Sample` or `Samples` folder below the library root, or one whose name ends
 * in `-sample`, `.sample` or `_sample` or is `sample` alone.
 */
export function isSampleClip(absolutePath: string, libraryRoot: string): boolean {
  const stem = path.basename(absolutePath, path.extname(absolutePath)).trim()

  if (SAMPLE_STEM.test(stem)) {
    return true
  }

  const relative = path.relative(libraryRoot, path.dirname(absolutePath))

  if (!relative || relative.startsWith('..')) {
    return false
  }

  return relative.split(path.sep).some((segment) => SAMPLE_FOLDER.test(segment.trim()))
}
