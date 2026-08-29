import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { promisify } from 'node:util'

import { describe, expect, it } from '@jest/globals'

const execFileAsync = promisify(execFile)

const PACKAGE_ROOT = path.resolve(__dirname, '../..')
const GENERATOR = path.join(PACKAGE_ROOT, 'scripts/generateClient.mjs')
const VENDORED_SPEC = path.join(PACKAGE_ROOT, 'spec/openapi.json')
const OUTPUT = path.join(PACKAGE_ROOT, 'src/generated/mediaApi.ts')

const check = () => execFileAsync('node', [GENERATOR, '--check'], { cwd: PACKAGE_ROOT })

describe('generated Media Server client', () => {
  it('has both the vendored spec and the generated client committed', () => {
    expect(existsSync(VENDORED_SPEC)).toBe(true)
    expect(existsSync(OUTPUT)).toBe(true)
  })

  // Purely internal: the client is compared against this package's own snapshot,
  // never against the Media Server's spec. A Media Server API change on its own
  // must not be able to fail this.
  it('matches the vendored spec snapshot', async () => {
    await expect(check()).resolves.toMatchObject({
      stdout: expect.stringContaining('up to date'),
    })
  }, 120_000)

  it('generates from inside the package, not from the Media Server', async () => {
    const { stdout } = await check()

    expect(stdout).toContain('spec/openapi.json')
    expect(stdout).not.toContain('..')
    expect(stdout).not.toContain('media/openapi.json')
  }, 120_000)
})
