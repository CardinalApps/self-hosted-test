import { GoneException, UnauthorizedException } from '@nestjs/common'

import { AttachLocalUserToRequest } from '../../../middleware/AttachLocalUser.middleware'
import { PERSONAL_ACCESS_TOKEN_PREFIX } from '../../../utils/jwt'
import { AUTH_METHOD, PAT_ERROR_CODE } from './types'

const mockResponse = () => {
  const headers: Record<string, string> = {}
  return {
    headers,
    header: jest.fn((k: string, v: string) => { headers[k] = v }),
    setHeader: jest.fn((k: string, v: string) => { headers[k] = v }),
  }
}

const A_SECRET = `${PERSONAL_ACCESS_TOKEN_PREFIX}0123456789012345678901234567890123456789`

const buildMiddleware = (personalAccessTokenService, userService = {}, tokenService = {}) =>
  new AttachLocalUserToRequest(
    userService as never,
    tokenService as never,
    personalAccessTokenService as never,
  )

describe('AttachLocalUserToRequest with a personal access token', () => {
  it('attaches the owning user and marks the request', async () => {
    const user = { userId: 'u1', roles: [{ role: 'administrator' }] }
    const personalAccessTokenService = {
      resolveActiveToken: jest.fn().mockResolvedValue({ tokenId: 't1', user }),
      touchLastUsed: jest.fn().mockResolvedValue(undefined),
    }
    const request = { headers: { authorization: A_SECRET }, query: {} }
    const next = jest.fn()

    await buildMiddleware(personalAccessTokenService).use(request, mockResponse() as never, next)

    expect(personalAccessTokenService.resolveActiveToken).toHaveBeenCalledWith(A_SECRET)
    expect((request as never as { user: unknown }).user).toBe(user)
    expect((request as never as { authMethod: string }).authMethod).toBe(AUTH_METHOD.PERSONAL_ACCESS_TOKEN)
    expect(next).toHaveBeenCalledTimes(1)
  })

  it('records last use without making the request wait on it', async () => {
    const user = { userId: 'u1' }
    let settle: () => void
    const pending = new Promise<void>((resolve) => { settle = resolve })
    const personalAccessTokenService = {
      resolveActiveToken: jest.fn().mockResolvedValue({ tokenId: 't1', user }),
      touchLastUsed: jest.fn().mockReturnValue(pending),
    }
    const next = jest.fn()

    await buildMiddleware(personalAccessTokenService)
      .use({ headers: { authorization: A_SECRET }, query: {} }, mockResponse() as never, next)

    expect(next).toHaveBeenCalledTimes(1)
    expect(personalAccessTokenService.touchLastUsed).toHaveBeenCalledWith('t1')
    settle()
    await pending
  })

  it('survives a failure to record last use', async () => {
    const personalAccessTokenService = {
      resolveActiveToken: jest.fn().mockResolvedValue({ tokenId: 't1', user: { userId: 'u1' } }),
      touchLastUsed: jest.fn().mockRejectedValue(new Error('database is gone')),
    }
    const next = jest.fn()

    await buildMiddleware(personalAccessTokenService)
      .use({ headers: { authorization: A_SECRET }, query: {} }, mockResponse() as never, next)

    expect(next).toHaveBeenCalledTimes(1)
  })

  it('rejects an unknown token with 401 and never 410', async () => {
    const personalAccessTokenService = {
      resolveActiveToken: jest.fn().mockResolvedValue(null),
      touchLastUsed: jest.fn(),
    }
    const response = mockResponse()
    const next = jest.fn()

    const attempt = buildMiddleware(personalAccessTokenService)
      .use({ headers: { authorization: A_SECRET }, query: {} }, response as never, next)

    await expect(attempt).rejects.toBeInstanceOf(UnauthorizedException)
    await expect(attempt).rejects.not.toBeInstanceOf(GoneException)
    expect(response.headers['Cache-Control']).toBe('no-store')
    expect(next).not.toHaveBeenCalled()
  })

  it('reports a machine-readable code on refusal', async () => {
    const personalAccessTokenService = {
      resolveActiveToken: jest.fn().mockResolvedValue(null),
      touchLastUsed: jest.fn(),
    }

    await buildMiddleware(personalAccessTokenService)
      .use({ headers: { authorization: A_SECRET }, query: {} }, mockResponse() as never, jest.fn())
      .then(
        () => { throw new Error('should have thrown') },
        (error) => expect(error.getResponse()).toMatchObject({ code: PAT_ERROR_CODE.PAT_INVALID }),
      )
  })

  it('rejects a token whose row carries no user', async () => {
    const personalAccessTokenService = {
      resolveActiveToken: jest.fn().mockResolvedValue({ tokenId: 't1', user: null }),
      touchLastUsed: jest.fn(),
    }

    await expect(
      buildMiddleware(personalAccessTokenService)
        .use({ headers: { authorization: A_SECRET }, query: {} }, mockResponse() as never, jest.fn()),
    ).rejects.toBeInstanceOf(UnauthorizedException)
  })

  it('accepts a personal access token from the token query parameter', async () => {
    const user = { userId: 'u1' }
    const personalAccessTokenService = {
      resolveActiveToken: jest.fn().mockResolvedValue({ tokenId: 't1', user }),
      touchLastUsed: jest.fn().mockResolvedValue(undefined),
    }
    const request = { headers: {}, query: { token: A_SECRET } }
    const next = jest.fn()

    await buildMiddleware(personalAccessTokenService).use(request, mockResponse() as never, next)

    expect((request as never as { user: unknown }).user).toBe(user)
    expect(next).toHaveBeenCalledTimes(1)
  })

  it('never reads a personal access token from the CardinalTolkien header', async () => {
    const personalAccessTokenService = {
      resolveActiveToken: jest.fn(),
      touchLastUsed: jest.fn(),
    }
    const request = { headers: { cardinaltolkien: A_SECRET }, query: {} }
    const next = jest.fn()

    await buildMiddleware(personalAccessTokenService).use(request, mockResponse() as never, next)

    expect(personalAccessTokenService.resolveActiveToken).not.toHaveBeenCalled()
    expect((request as never as { user: unknown }).user).toBeUndefined()
    expect(next).toHaveBeenCalledTimes(1)
  })
})

describe('AttachLocalUserToRequest without a personal access token', () => {
  it('stays anonymous when no credential is presented', async () => {
    const personalAccessTokenService = { resolveActiveToken: jest.fn(), touchLastUsed: jest.fn() }
    const next = jest.fn()

    await buildMiddleware(personalAccessTokenService).use({ headers: {}, query: {} }, mockResponse() as never, next)

    expect(personalAccessTokenService.resolveActiveToken).not.toHaveBeenCalled()
    expect(next).toHaveBeenCalledTimes(1)
  })

  it('still sends a JWT down the unchanged JWT path', async () => {
    const personalAccessTokenService = { resolveActiveToken: jest.fn(), touchLastUsed: jest.fn() }
    const tokenService = { verifyAccessToken: jest.fn().mockReturnValue('valid'), readSessionOrigin: jest.fn().mockReturnValue(null) }
    const user = { userId: 'u1' }
    const userService = { getUserByLocalJWT: jest.fn().mockResolvedValue(user) }
    const request = { headers: { authorization: 'Bearer a.jwt.value' }, query: {} }
    const next = jest.fn()

    await buildMiddleware(personalAccessTokenService, userService, tokenService)
      .use(request, mockResponse() as never, next)

    expect(personalAccessTokenService.resolveActiveToken).not.toHaveBeenCalled()
    expect(tokenService.verifyAccessToken).toHaveBeenCalledWith('a.jwt.value')
    expect((request as never as { user: unknown }).user).toBe(user)
    expect((request as never as { authMethod?: string }).authMethod).toBeUndefined()
    expect(next).toHaveBeenCalledTimes(1)
  })

  it('still returns 410 for a JWT that fails verification', async () => {
    const personalAccessTokenService = { resolveActiveToken: jest.fn(), touchLastUsed: jest.fn() }
    const tokenService = { verifyAccessToken: jest.fn().mockReturnValue('invalid') }

    await expect(
      buildMiddleware(personalAccessTokenService, {}, tokenService)
        .use({ headers: { authorization: 'Bearer a.jwt.value' }, query: {} }, mockResponse() as never, jest.fn()),
    ).rejects.toBeInstanceOf(GoneException)
  })

  it('still returns 401 for an expired JWT', async () => {
    const personalAccessTokenService = { resolveActiveToken: jest.fn(), touchLastUsed: jest.fn() }
    const tokenService = { verifyAccessToken: jest.fn().mockReturnValue('expired') }

    await expect(
      buildMiddleware(personalAccessTokenService, {}, tokenService)
        .use({ headers: { authorization: 'Bearer a.jwt.value' }, query: {} }, mockResponse() as never, jest.fn()),
    ).rejects.toBeInstanceOf(UnauthorizedException)
  })

  it('still returns 410 when a valid JWT maps to no user', async () => {
    const personalAccessTokenService = { resolveActiveToken: jest.fn(), touchLastUsed: jest.fn() }
    const tokenService = { verifyAccessToken: jest.fn().mockReturnValue('valid') }
    const userService = { getUserByLocalJWT: jest.fn().mockResolvedValue(null) }

    await expect(
      buildMiddleware(personalAccessTokenService, userService, tokenService)
        .use({ headers: { authorization: 'Bearer a.jwt.value' }, query: {} }, mockResponse() as never, jest.fn()),
    ).rejects.toBeInstanceOf(GoneException)
  })
})
