import { GoneException, UnauthorizedException } from '@nestjs/common'

import { AttachLocalUserToRequest, isSessionRequest, isTranscodeMediaRequest } from './AttachLocalUser.middleware'
import { SESSION_ORIGIN } from '../modules/auth/types'

const mockResponse = () => ({
  header: jest.fn(),
  setHeader: jest.fn(),
})

const buildMiddleware = (tokenStatus: 'valid' | 'expired' | 'invalid', user: unknown = null, origin: string | null = null) =>
  new AttachLocalUserToRequest(
    { getUserByLocalJWT: jest.fn().mockResolvedValue(user) } as never,
    {
      verifyAccessToken: jest.fn().mockReturnValue(tokenStatus),
      readSessionOrigin: jest.fn().mockReturnValue(origin),
    } as never,
    { resolveActiveToken: jest.fn() } as never,
  )

const requestTo = (originalUrl: string) => ({
  headers: { authorization: 'Bearer some.stale.token' },
  query: {},
  originalUrl,
})

describe('isSessionRequest', () => {
  it('names the login and refresh routes, with or without a version prefix or a query', () => {
    expect(isSessionRequest({ originalUrl: '/api/v1/auth/login' })).toBe(true)
    expect(isSessionRequest({ originalUrl: '/api/v1/auth/refresh?x=1' })).toBe(true)
    expect(isSessionRequest({ originalUrl: '/api/auth/login/' })).toBe(true)
    expect(isSessionRequest({ url: '/api/v1/auth/refresh' })).toBe(true)
    expect(isSessionRequest({ originalUrl: '/api/v1/auth/token' })).toBe(true)
    expect(isSessionRequest({ originalUrl: '/api/v1/auth/revoke' })).toBe(true)
  })

  it('leaves every other route alone', () => {
    expect(isSessionRequest({ originalUrl: '/api/v1/auth/logout' })).toBe(false)
    expect(isSessionRequest({ originalUrl: '/api/v1/user' })).toBe(false)
    expect(isSessionRequest({ originalUrl: '/api/v1/auth/login-history' })).toBe(false)
    expect(isSessionRequest({})).toBe(false)
  })
})

describe('AttachLocalUserToRequest on a session request', () => {
  it('treats an expired token as absent on login', async () => {
    const next = jest.fn()
    const request = requestTo('/api/v1/auth/login')

    await buildMiddleware('expired').use(request, mockResponse() as never, next)

    expect(next).toHaveBeenCalledTimes(1)
    expect((request as { user?: unknown }).user).toBeUndefined()
  })

  // The token another Media Server issued must not read as "this user is gone" here
  it('treats a foreign token as absent on refresh', async () => {
    const next = jest.fn()

    await buildMiddleware('invalid').use(requestTo('/api/v1/auth/refresh'), mockResponse() as never, next)

    expect(next).toHaveBeenCalledTimes(1)
  })

  it('still attaches the user for a valid token on login', async () => {
    const user = { userId: 'u1' }
    const next = jest.fn()
    const request = requestTo('/api/v1/auth/login')

    await buildMiddleware('valid', user).use(request, mockResponse() as never, next)

    expect((request as { user?: unknown }).user).toBe(user)
    expect(next).toHaveBeenCalledTimes(1)
  })
})

describe('isTranscodeMediaRequest', () => {
  it('names the playlists, segments and stop route of a transcode session', () => {
    expect(isTranscodeMediaRequest({ originalUrl: '/api/v1/transcode/sessions/abc_-1/master.m3u8' })).toBe(true)
    expect(isTranscodeMediaRequest({ originalUrl: '/api/v1/transcode/sessions/abc/audio-1.m3u8?x=1' })).toBe(true)
    expect(isTranscodeMediaRequest({ originalUrl: '/api/v1/transcode/sessions/abc/video/init.mp4' })).toBe(true)
    expect(isTranscodeMediaRequest({ originalUrl: '/api/v1/transcode/sessions/abc/audio-0/12.m4s' })).toBe(true)
    expect(isTranscodeMediaRequest({ originalUrl: '/api/v1/transcode/sessions/abc_-1' })).toBe(true)
  })

  it('leaves the bench and every other route alone', () => {
    expect(isTranscodeMediaRequest({ originalUrl: '/api/v1/transcode/sessions' })).toBe(false)
    expect(isTranscodeMediaRequest({ originalUrl: '/api/v1/transcode/bench/sessions/abc' })).toBe(false)
    expect(isTranscodeMediaRequest({ originalUrl: '/api/v1/transcode/sessions/abc/stats' })).toBe(false)
    expect(isTranscodeMediaRequest({ originalUrl: '/api/v1/transcode/sessions/abc/video/1.m4s/extra' })).toBe(false)
    expect(isTranscodeMediaRequest({ originalUrl: '/api/v1/cinema/movie/stream/abc' })).toBe(false)
  })
})

describe('AttachLocalUserToRequest on transcode media', () => {
  // A Roku Video node keeps sending the HttpHeaders it started with
  it('treats a token that expired mid-film as absent', async () => {
    const next = jest.fn()

    await buildMiddleware('expired').use(requestTo('/api/v1/transcode/sessions/abc/video/400.m4s'), mockResponse() as never, next)

    expect(next).toHaveBeenCalledTimes(1)
  })
})

describe('AttachLocalUserToRequest elsewhere', () => {
  it('still answers 401 for an expired token', async () => {
    await expect(buildMiddleware('expired').use(requestTo('/api/v1/user'), mockResponse() as never, jest.fn()))
      .rejects.toBeInstanceOf(UnauthorizedException)
  })

  it('still answers 410 for a foreign token', async () => {
    await expect(buildMiddleware('invalid').use(requestTo('/api/v1/user'), mockResponse() as never, jest.fn()))
      .rejects.toBeInstanceOf(GoneException)
  })
})

describe('AttachLocalUserToRequest and how the session began', () => {
  it('marks a request whose session began with a cloud token exchange', async () => {
    const request = requestTo('/api/v1/users/current')

    await buildMiddleware('valid', { userId: 'u1' }, SESSION_ORIGIN.CLOUD_TOKEN_EXCHANGE).use(request, mockResponse() as never, jest.fn())

    expect((request as { sessionOrigin?: string }).sessionOrigin).toBe(SESSION_ORIGIN.CLOUD_TOKEN_EXCHANGE)
  })

  it('leaves an ordinary session unmarked', async () => {
    const request = requestTo('/api/v1/users/current')

    await buildMiddleware('valid', { userId: 'u1' }).use(request, mockResponse() as never, jest.fn())

    expect((request as { sessionOrigin?: string }).sessionOrigin).toBeUndefined()
  })
})
