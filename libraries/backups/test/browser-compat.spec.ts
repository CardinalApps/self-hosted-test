import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

import {
  test,
  expect,
  describe,
} from '@jest/globals'

// This package runs unchanged in the account portal, so nothing under src/ may pull in a Node
// builtin. Jest proves the WebCrypto path works but not that the imports are portable, and the
// package's `no-restricted-imports` eslint rule only warns (the shared config downgrades
// everything), so the hard gate lives here.
//
// Type-only positions (`typeof import('node:zlib')`) are erased by the compiler and are allowed;
// so is a specifier held in a variable and resolved at runtime behind a capability check, which is
// how the manifest writer reaches Node's zstd without breaking browsers.

const SRC = join(__dirname, '..', 'src')

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return sourceFiles(path)
    return entry.name.endsWith('.ts') ? [path] : []
  })
}

function staticNodeImports(source: string): string[] {
  const withoutTypePositions = source.replace(/typeof\s+import\s*\(\s*['"][^'"]+['"]\s*\)/g, '')
  const patterns = [
    /\bfrom\s*['"](node:[^'"]+)['"]/g,
    /\bimport\s*\(\s*['"](node:[^'"]+)['"]\s*\)/g,
    /\brequire\s*\(\s*['"](node:[^'"]+)['"]\s*\)/g,
    /^\s*import\s+['"](node:[^'"]+)['"]/gm,
  ]

  return patterns.flatMap((pattern) => Array.from(withoutTypePositions.matchAll(pattern), (m) => m[1]))
}

describe('browser compatibility', () => {
  const files = sourceFiles(SRC)

  test('there are source files to check', () => {
    expect(files.length).toBeGreaterThan(5)
  })

  test.each(files.map((file) => [file.slice(SRC.length + 1), file]))('%s imports no node: builtin', (_name, file) => {
    expect(staticNodeImports(readFileSync(file, 'utf8'))).toEqual([])
  })

  // Guard the guard: the detector must actually see the shapes it claims to catch.
  test('the detector catches every static import shape', () => {
    expect(staticNodeImports("import { x } from 'node:fs'")).toEqual(['node:fs'])
    expect(staticNodeImports("import 'node:fs'")).toEqual(['node:fs'])
    expect(staticNodeImports("await import('node:fs')")).toEqual(['node:fs'])
    expect(staticNodeImports("require('node:fs')")).toEqual(['node:fs'])
    expect(staticNodeImports("const t: typeof import('node:fs') = x")).toEqual([])
  })
})
