import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const { exports } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')) as {
  exports: Record<string, string | null>,
}

const INDEX = /^index\.(ts|tsx|js|jsx)$/

const indexedDirectories = (dir: string): [string, string][] =>
  fs.readdirSync(path.join(root, dir), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .flatMap((entry) => {
      const sub = `${dir}/${entry.name}`
      const index = fs.readdirSync(path.join(root, sub)).find((file) => INDEX.test(file))

      return [...(index ? [[sub, index] as [string, string]] : []), ...indexedDirectories(sub)]
    })

/*
  Vite resolves an `exports` target as a file and never looks for a directory's index, so the
  `./src/*` pattern alone would break every `@cardinalapps/ui/src/<dir>` import in the apps. Each
  directory that has an index is therefore exported by name. The branded layer has no such entries:
  it is reached only through its subpaths.
*/
describe('package exports', () => {
  it('exports every legacy directory that has an index, by name', () => {
    const missing = indexedDirectories('src')
      .filter(([dir]) => !dir.startsWith('src/branded/'))
      .filter(([dir, index]) => exports[`./${dir}`] !== `./${dir}/${index}`)
      .map(([dir, index]) => `"./${dir}": "./${dir}/${index}"`)

    expect(missing).toEqual([])
  })

  it('points every named export at a file that exists', () => {
    const broken = Object.entries(exports)
      .filter(([key]) => !key.includes('*'))
      .filter(([, target]) => !target || !fs.existsSync(path.join(root, target)))

    expect(broken).toEqual([])
  })

  it('reaches the branded layer only through its subpaths', () => {
    expect(exports['./src/branded/*']).toBeNull()
    expect(Object.keys(exports).filter((key) => key.startsWith('./src/branded/') && key !== './src/branded/*')).toEqual([])
    expect(exports['./shell/*']).toBe('./src/branded/shell/*/index.ts')
  })
})
