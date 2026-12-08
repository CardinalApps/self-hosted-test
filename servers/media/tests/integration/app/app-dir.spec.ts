import * as os from 'os'
import * as path from 'path'

import { getAppDir } from '../../../src/utils/env'

describe('app directory isolation', () => {
  it('resolves the app directory inside the temp dir, never the real per-platform config dir', () => {
    const appDir = getAppDir()
    const relativeToTmp = path.relative(os.tmpdir(), appDir)

    expect(relativeToTmp.startsWith('..')).toBe(false)
    expect(path.isAbsolute(relativeToTmp)).toBe(false)
    expect(appDir).not.toContain(path.join(os.homedir(), '.config'))
    expect(appDir).not.toContain(path.join(os.homedir(), 'Library'))
  })

  it('appends path segments to the overridden directory', () => {
    expect(getAppDir('photo_thumbnails', 'a.jpeg')).toBe(path.join(getAppDir(), 'photo_thumbnails', 'a.jpeg'))
  })
})
