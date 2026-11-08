import * as fs from 'fs'
import * as fsExtra from 'fs-extra'

import { getSigningSecret } from './jwt'

jest.mock('fs', () => ({ ...jest.requireActual('fs'), readFileSync: jest.fn(), writeFileSync: jest.fn() }))
jest.mock('fs-extra', () => ({ ...jest.requireActual('fs-extra'), ensureFileSync: jest.fn() }))

/* Every session token is signed with this secret, so a value anyone can read (one written into the
   open-source code) would let anyone mint a session for any user. Without a secret of its own, the
   server must not start. */
describe('getSigningSecret', () => {
  const readFileSync = jest.mocked(fs.readFileSync)
  const writeFileSync = jest.mocked(fs.writeFileSync)
  const ensureFileSync = jest.mocked(fsExtra.ensureFileSync)

  beforeEach(() => {
    jest.resetAllMocks()
    delete process.env.SIGNING_SECRET
  })

  it('uses SIGNING_SECRET when it is set', () => {
    process.env.SIGNING_SECRET = 'a-secret-from-the-environment-of-40-chars'

    expect(getSigningSecret()).toBe('a-secret-from-the-environment-of-40-chars')
  })

  it('uses the secret stored in the app directory', () => {
    readFileSync.mockReturnValue('a-stored-secret-long-enough-to-be-used-ok')

    expect(getSigningSecret()).toBe('a-stored-secret-long-enough-to-be-used-ok')
  })

  it('generates and stores a secret on first start', () => {
    readFileSync.mockReturnValue('')

    const secret = getSigningSecret()

    expect(secret).toMatch(/^[0-9a-f]{128}$/)
    expect(writeFileSync).toHaveBeenCalledWith(expect.any(String), secret)
  })

  it('reads SIGNING_SECRET as text, even when it looks like a number', () => {
    process.env.SIGNING_SECRET = '1234567890123456789012345678901234567890'

    expect(getSigningSecret()).toBe('1234567890123456789012345678901234567890')
  })

  it('refuses a blank SIGNING_SECRET', () => {
    process.env.SIGNING_SECRET = '   '

    expect(() => getSigningSecret()).toThrow(/SIGNING_SECRET/)
  })

  it('accepts a short SIGNING_SECRET the admin chose, as text', () => {
    process.env.SIGNING_SECRET = 'true'

    expect(getSigningSecret()).toBe('true')
  })

  it('replaces a stored secret that is blank or too short', () => {
    readFileSync.mockReturnValue('  \n')

    const secret = getSigningSecret()

    expect(secret).toMatch(/^[0-9a-f]{128}$/)
    expect(writeFileSync).toHaveBeenCalledWith(expect.any(String), secret)
  })

  it('refuses to start when the secret can be neither read nor written', () => {
    ensureFileSync.mockImplementation(() => { throw new Error('EACCES: permission denied') })

    expect(() => getSigningSecret()).toThrow(/SIGNING_SECRET/)
  })

  it('refuses to start when a new secret cannot be stored', () => {
    readFileSync.mockReturnValue('')
    writeFileSync.mockImplementation(() => { throw new Error('EROFS: read-only file system') })

    expect(() => getSigningSecret()).toThrow(/SIGNING_SECRET/)
  })
})
