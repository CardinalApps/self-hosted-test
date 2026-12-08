import { InvitationsTokenRefresher, InvitationsAuthError, INVITATIONS_CREDENTIAL_REFUSED } from './invitations-token-refresher'
import { DatabaseService } from '../database/database.service'
import { OPTIONS } from '../../utils/options'

jest.mock('@cardinalapps/topology/dist/cjs', () => ({
  ...jest.requireActual('@cardinalapps/topology/dist/cjs'),
  fetchAuthAPI: jest.fn(),
}))

import { fetchAuthAPI } from '@cardinalapps/topology/dist/cjs'

const mockedFetchAuthAPI = fetchAuthAPI as jest.Mock

// Builds an unsigned-but-decodable JWT with the given time until expiry
function makeJwt(expiresInMs: number): string {
  const b64 = (obj: Record<string, unknown>) => Buffer.from(JSON.stringify(obj)).toString('base64url')
  const exp = Math.floor((Date.now() + expiresInMs) / 1000)
  return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: 'user-1', exp })}.fakesig`
}

function makeDb(options: Record<string, string> = {}) {
  return {
    getOption: jest.fn(async (name: string) => options[name]),
    saveOption: jest.fn(async (name: string, value: string) => {
      options[name] = value
      return {}
    }),
  }
}

function okResponse(jwt: string) {
  return { status: 200, json: async () => ({ JWT: jwt }) }
}

afterEach(() => {
  jest.resetAllMocks()
})

describe('InvitationsTokenRefresher', () => {
  it('throws InvitationsAuthError when no server token is stored', async () => {
    const refresher = new InvitationsTokenRefresher(makeDb() as unknown as DatabaseService)

    await expect(refresher.getCurrentToken()).rejects.toBeInstanceOf(InvitationsAuthError)
    expect(mockedFetchAuthAPI).not.toHaveBeenCalled()
  })

  it('tells the owner what to do about a credential the cloud will not honour', async () => {
    const db = makeDb({ [OPTIONS.INVITATIONS_SERVER_TOKEN.name]: makeJwt(1000000000) })
    mockedFetchAuthAPI.mockResolvedValue({ status: 401, json: async () => ({ message: 'Invalid or expired server token.' }) })

    const refresher = new InvitationsTokenRefresher(db as unknown as DatabaseService)
    const err = await refresher.getCurrentToken().catch((e) => e)

    expect(err).toBeInstanceOf(InvitationsAuthError)
    expect(err.code).toBe(INVITATIONS_CREDENTIAL_REFUSED)
    expect(err.message).toContain('creating an invitation while signed in with')
    expect(err.message).not.toContain('Re-connect')
  })

  it('does not mark a missing credential as a refused one', async () => {
    const refresher = new InvitationsTokenRefresher(makeDb() as unknown as DatabaseService)
    const err = await refresher.getCurrentToken().catch((e) => e)

    expect(err.code).toBeUndefined()
  })

  it('discards the stored credential once the cloud has refused it', async () => {
    const db = makeDb({ [OPTIONS.INVITATIONS_SERVER_TOKEN.name]: makeJwt(1000000000) })
    mockedFetchAuthAPI.mockResolvedValue({ status: 401, json: async () => ({}) })

    const refresher = new InvitationsTokenRefresher(db as unknown as DatabaseService)
    await refresher.getCurrentToken().catch(() => null)
    await refresher.discardRejectedServerToken()

    await expect(refresher.hasServerToken()).resolves.toBe(false)
  })

  it('keeps a credential stored after the refused one was replaced', async () => {
    const options = { [OPTIONS.INVITATIONS_SERVER_TOKEN.name]: makeJwt(1000000000) }
    const db = makeDb(options)
    mockedFetchAuthAPI.mockResolvedValue({ status: 401, json: async () => ({}) })

    const refresher = new InvitationsTokenRefresher(db as unknown as DatabaseService)
    await refresher.getCurrentToken().catch(() => null)
    const replacement = makeJwt(2000000000)
    await refresher.storeServerToken(replacement)
    await refresher.discardRejectedServerToken()

    expect(options[OPTIONS.INVITATIONS_SERVER_TOKEN.name]).toBe(replacement)
  })

  it('keeps a credential the cloud has not refused', async () => {
    const db = makeDb({ [OPTIONS.INVITATIONS_SERVER_TOKEN.name]: makeJwt(1000000000) })

    const refresher = new InvitationsTokenRefresher(db as unknown as DatabaseService)
    await refresher.discardRejectedServerToken()

    await expect(refresher.hasServerToken()).resolves.toBe(true)
  })

  it('deletes the stored credential and the access token it produced', async () => {
    const db = makeDb({ [OPTIONS.INVITATIONS_SERVER_TOKEN.name]: makeJwt(1000000000) })
    mockedFetchAuthAPI.mockResolvedValue(okResponse(makeJwt(1000 * 60 * 20)))

    const refresher = new InvitationsTokenRefresher(db as unknown as DatabaseService)
    await refresher.getCurrentToken()
    await refresher.deleteServerToken()

    await expect(refresher.hasServerToken()).resolves.toBe(false)
    await expect(refresher.getCurrentToken()).rejects.toBeInstanceOf(InvitationsAuthError)
  })

  it('exchanges the stored server token for an access token', async () => {
    const serverToken = makeJwt(1000 * 60 * 60 * 24 * 300)
    const accessToken = makeJwt(1000 * 60 * 15)
    const db = makeDb({ [OPTIONS.INVITATIONS_SERVER_TOKEN.name]: serverToken })
    mockedFetchAuthAPI.mockResolvedValue(okResponse(accessToken))

    const refresher = new InvitationsTokenRefresher(db as unknown as DatabaseService)

    await expect(refresher.getCurrentToken()).resolves.toBe(accessToken)
    expect(mockedFetchAuthAPI).toHaveBeenCalledWith(
      '/auth/server-refresh',
      'POST',
      expect.anything(),
      expect.objectContaining({ body: { token: serverToken }, returnRawResponse: true }),
    )
  })

  it('does not read the Remote Access or backup credentials', async () => {
    const db = makeDb({
      [OPTIONS.CONNECT_SERVER_TOKEN.name]: makeJwt(1000000000),
      [OPTIONS.BACKUP_SERVER_TOKEN.name]: makeJwt(1000000000),
    })

    const refresher = new InvitationsTokenRefresher(db as unknown as DatabaseService)

    await expect(refresher.getCurrentToken()).rejects.toBeInstanceOf(InvitationsAuthError)
    expect(db.getOption).not.toHaveBeenCalledWith(OPTIONS.CONNECT_SERVER_TOKEN.name)
    expect(db.getOption).not.toHaveBeenCalledWith(OPTIONS.BACKUP_SERVER_TOKEN.name)
  })

  it('returns the cached access token while it has more than 10 minutes left', async () => {
    const db = makeDb({ [OPTIONS.INVITATIONS_SERVER_TOKEN.name]: makeJwt(1000000000) })
    mockedFetchAuthAPI.mockResolvedValue(okResponse(makeJwt(1000 * 60 * 20)))

    const refresher = new InvitationsTokenRefresher(db as unknown as DatabaseService)
    await refresher.getCurrentToken()
    await refresher.getCurrentToken()

    expect(mockedFetchAuthAPI).toHaveBeenCalledTimes(1)
  })

  it('refreshes when the cached access token has less than 10 minutes left', async () => {
    const db = makeDb({ [OPTIONS.INVITATIONS_SERVER_TOKEN.name]: makeJwt(1000000000) })
    mockedFetchAuthAPI.mockResolvedValueOnce(okResponse(makeJwt(1000 * 60 * 5)))
    mockedFetchAuthAPI.mockResolvedValueOnce(okResponse(makeJwt(1000 * 60 * 20)))

    const refresher = new InvitationsTokenRefresher(db as unknown as DatabaseService)
    await refresher.getCurrentToken()
    await refresher.getCurrentToken()

    expect(mockedFetchAuthAPI).toHaveBeenCalledTimes(2)
  })

  it('drops the cached access token when a new credential is stored', async () => {
    const db = makeDb({ [OPTIONS.INVITATIONS_SERVER_TOKEN.name]: makeJwt(1000000000) })
    mockedFetchAuthAPI.mockResolvedValue(okResponse(makeJwt(1000 * 60 * 20)))

    const refresher = new InvitationsTokenRefresher(db as unknown as DatabaseService)
    await refresher.getCurrentToken()
    await refresher.storeServerToken(makeJwt(1000000000))
    await refresher.getCurrentToken()

    expect(mockedFetchAuthAPI).toHaveBeenCalledTimes(2)
    expect(db.saveOption).toHaveBeenCalledWith(OPTIONS.INVITATIONS_SERVER_TOKEN.name, expect.any(String))
  })

  it('throws a plain error on cloud IDP 5xx, which retrying may clear', async () => {
    const db = makeDb({ [OPTIONS.INVITATIONS_SERVER_TOKEN.name]: makeJwt(1000000000) })
    mockedFetchAuthAPI.mockResolvedValue({ status: 500, json: async () => ({}) })

    const refresher = new InvitationsTokenRefresher(db as unknown as DatabaseService)
    const err = await refresher.getCurrentToken().catch((e) => e)

    expect(err).toBeInstanceOf(Error)
    expect(err).not.toBeInstanceOf(InvitationsAuthError)
  })

  it('throws a plain error when the cloud is unreachable', async () => {
    const db = makeDb({ [OPTIONS.INVITATIONS_SERVER_TOKEN.name]: makeJwt(1000000000) })
    mockedFetchAuthAPI.mockRejectedValue(new TypeError('fetch failed'))

    const refresher = new InvitationsTokenRefresher(db as unknown as DatabaseService)
    const err = await refresher.getCurrentToken().catch((e) => e)

    expect(err).toBeInstanceOf(Error)
    expect(err).not.toBeInstanceOf(InvitationsAuthError)
  })

  it('reports whether a credential is stored', async () => {
    const withOne = new InvitationsTokenRefresher(
      makeDb({ [OPTIONS.INVITATIONS_SERVER_TOKEN.name]: makeJwt(1000) }) as unknown as DatabaseService,
    )
    const without = new InvitationsTokenRefresher(makeDb() as unknown as DatabaseService)

    await expect(withOne.hasServerToken()).resolves.toBe(true)
    await expect(without.hasServerToken()).resolves.toBe(false)
  })
})
