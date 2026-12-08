import { HttpException, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common'
import { Request, Response } from 'express'

import { LoginController } from './auth.controller'
import { AuthService } from './auth.service'
import { TokenService, RefreshTokenVerification } from './token.service'
import { AUTH_ERROR_CODE } from './types'
import { UserService } from '../user/user.service'
import { CloudUserService, CloudUserLookupError } from '../user/cloud-user.service'
import { CorsService } from '../cors/cors.service'
import { CardinalApp } from '../../utils/apps'

const COOKIE_NAME = 'cardinal_refresh_tolkien_3f9a1c2e'
const LINKED_USER = { userId: 'local-1', cardinalId: 'cloud-1', role: 'administrator' }
const CLOUD_USER = { userId: 'cloud-1', role: 'active', confirmedEmail: true }

function makeDeps() {
  const authService = {
    login: jest.fn(async () => ({ JWT: 'access.tolkien', refreshToken: 'refresh.tolkien', user: LINKED_USER })),
  }
  const tokenService = {
    getRefreshCookieName: jest.fn(async () => COOKIE_NAME),
    getSessionTimeout: jest.fn(async () => '7d'),
    getRefreshCookieMaxAge: jest.fn(async () => 604800000),
    verifyRefreshToken: jest.fn<RefreshTokenVerification, [string]>(() => ({ outcome: 'foreign' })),
    createAccessToken: jest.fn(async () => 'fresh.access.tolkien'),
    createRefreshToken: jest.fn(async () => 'fresh.refresh.tolkien'),
  }
  const userService = {
    get: jest.fn(async () => LINKED_USER),
    getUserByCardinalId: jest.fn(async (cardinalId: string) => (cardinalId === 'cloud-1' ? LINKED_USER : null)),
  }
  const cloudUserService = {
    getCardinalCloudUser: jest.fn(async () => CLOUD_USER),
    throwIfInvalidCardinalAccount: jest.fn(),
  }
  const corsService = {
    getOwnHostnames: jest.fn(async () => ['abc123.connect.cardinalapps.host']),
  }

  const controller = new LoginController(
    authService as unknown as AuthService,
    tokenService as unknown as TokenService,
    userService as unknown as UserService,
    cloudUserService as unknown as CloudUserService,
    corsService as unknown as CorsService,
  )

  return { controller, authService, tokenService, userService, cloudUserService, corsService }
}

function makeRequest(headers: Record<string, string> = {}, cookies: Record<string, string> = {}): Request {
  return { headers, cookies } as unknown as Request
}

function makeResponse() {
  const res = { cookie: jest.fn(), clearCookie: jest.fn() }
  return res as unknown as Response & typeof res
}

async function refusal(promise: Promise<unknown>): Promise<HttpException> {
  try {
    await promise
  } catch (error) {
    return error
  }
  throw new Error('Expected the call to be refused')
}

const CROSS_SITE = { 'sec-fetch-site': 'cross-site', cardinaltolkien: 'a.cloud.tolkien' }

describe('LoginController.refresh across sites', () => {
  it('mints a fresh access tolkien from a linked cloud token and sets no cookie', async () => {
    const { controller, tokenService, cloudUserService } = makeDeps()
    const res = makeResponse()

    const result = await controller.refresh(makeRequest(CROSS_SITE), res)

    expect(result).toEqual({ JWT: 'fresh.access.tolkien', scope: 'local' })
    expect(tokenService.createAccessToken).toHaveBeenCalledWith('local-1')
    expect(cloudUserService.getCardinalCloudUser).toHaveBeenCalledWith('a.cloud.tolkien')
    expect(res.cookie).not.toHaveBeenCalled()
    expect(res.clearCookie).not.toHaveBeenCalled()
  })

  it('names the missing cloud token when a cross-site caller sends nothing at all', async () => {
    const { controller, cloudUserService } = makeDeps()

    const error = await refusal(controller.refresh(makeRequest({ 'sec-fetch-site': 'cross-site' }), makeResponse()))

    expect(error).toBeInstanceOf(UnauthorizedException)
    expect(error.getResponse()).toMatchObject({ code: AUTH_ERROR_CODE.CLOUD_TOKEN_REQUIRED })
    expect(cloudUserService.getCardinalCloudUser).not.toHaveBeenCalled()
  })

  // The cloud credential is fine, the account merely is not a member here: the client must keep the cloud sign-in
  it('refuses an account with no link on this server without blaming the cloud token', async () => {
    const { controller, cloudUserService } = makeDeps()
    cloudUserService.getCardinalCloudUser.mockResolvedValue({ ...CLOUD_USER, userId: 'cloud-stranger' })

    const error = await refusal(controller.refresh(makeRequest(CROSS_SITE), makeResponse()))

    expect(error).toBeInstanceOf(UnauthorizedException)
    expect(error.getResponse()).not.toMatchObject({ code: AUTH_ERROR_CODE.CLOUD_TOKEN_REQUIRED })
  })

  it('refuses a cloud token the cloud rejected with the cloud token code', async () => {
    const { controller, cloudUserService } = makeDeps()
    cloudUserService.getCardinalCloudUser.mockRejectedValue(new CloudUserLookupError('Invalid or expired token.', true))

    const error = await refusal(controller.refresh(makeRequest(CROSS_SITE), makeResponse()))

    expect(error).toBeInstanceOf(UnauthorizedException)
    expect(error.getResponse()).toMatchObject({ code: AUTH_ERROR_CODE.CLOUD_TOKEN_REQUIRED })
  })

  it('refuses an account the cloud will not vouch for with the cloud token code', async () => {
    const { controller, cloudUserService } = makeDeps()
    cloudUserService.throwIfInvalidCardinalAccount.mockImplementation(() => { throw new Error('This user cannot be used.') })

    const error = await refusal(controller.refresh(makeRequest(CROSS_SITE), makeResponse()))

    expect(error).toBeInstanceOf(UnauthorizedException)
    expect(error.getResponse()).toMatchObject({ code: AUTH_ERROR_CODE.CLOUD_TOKEN_REQUIRED })
  })

  it('answers 503 and touches nothing when the cloud cannot be reached', async () => {
    const { controller, cloudUserService, tokenService } = makeDeps()
    cloudUserService.getCardinalCloudUser.mockRejectedValue(new CloudUserLookupError('The Cardinal cloud could not be reached.', false))
    const res = makeResponse()

    const error = await refusal(controller.refresh(makeRequest(CROSS_SITE), res))

    expect(error).toBeInstanceOf(ServiceUnavailableException)
    expect(error.getResponse()).toMatchObject({ code: AUTH_ERROR_CODE.CLOUD_UNAVAILABLE })
    expect(tokenService.createAccessToken).not.toHaveBeenCalled()
    expect(res.clearCookie).not.toHaveBeenCalled()
  })

  // A cross-site caller's own cookie never arrives, so one that does is the jar's, not the caller's
  it('ignores a foreign cookie and refreshes from the cloud token instead', async () => {
    const { controller, tokenService } = makeDeps()
    tokenService.verifyRefreshToken.mockReturnValue({ outcome: 'foreign' })
    const res = makeResponse()

    const result = await controller.refresh(makeRequest(CROSS_SITE, { [COOKIE_NAME]: 'another.servers.tolkien' }), res)

    expect(result.JWT).toBe('fresh.access.tolkien')
    expect(res.cookie).not.toHaveBeenCalled()
    expect(res.clearCookie).not.toHaveBeenCalled()
  })

  it('still rotates the cookie for a cross-site caller whose own cookie did arrive', async () => {
    const { controller, tokenService, cloudUserService } = makeDeps()
    tokenService.verifyRefreshToken.mockReturnValue({ outcome: 'valid', payload: { uid: 'local-1' } })
    const res = makeResponse()

    const result = await controller.refresh(makeRequest(CROSS_SITE, { [COOKIE_NAME]: 'own.tolkien' }), res)

    expect(result.JWT).toBe('fresh.access.tolkien')
    expect(cloudUserService.getCardinalCloudUser).toHaveBeenCalledWith('a.cloud.tolkien')
    expect(res.cookie).toHaveBeenCalledWith(COOKIE_NAME, 'fresh.refresh.tolkien', expect.objectContaining({ httpOnly: true }))
  })

  it('decides cross-site from the Origin when the browser sends no Sec-Fetch-Site', async () => {
    const { controller } = makeDeps()

    const result = await controller.refresh(
      makeRequest({ origin: 'https://music.cardinalapps.cloud', cardinaltolkien: 'a.cloud.tolkien' }),
      makeResponse(),
    )

    expect(result.JWT).toBe('fresh.access.tolkien')
  })
})

describe('LoginController.refresh on the same site', () => {
  // The cookie is the session on the same site; a cloud token alone does not resurrect one that ended
  it('does not accept a cloud token in place of a missing cookie', async () => {
    const { controller, cloudUserService } = makeDeps()

    const error = await refusal(controller.refresh(
      makeRequest({ 'sec-fetch-site': 'same-origin', cardinaltolkien: 'a.cloud.tolkien' }),
      makeResponse(),
    ))

    expect(error).toBeInstanceOf(UnauthorizedException)
    expect(error.getResponse()).not.toMatchObject({ code: AUTH_ERROR_CODE.CLOUD_TOKEN_REQUIRED })
    expect(cloudUserService.getCardinalCloudUser).not.toHaveBeenCalled()
  })

  it('refuses a foreign cookie the way it always has', async () => {
    const { controller, tokenService, cloudUserService } = makeDeps()
    tokenService.verifyRefreshToken.mockReturnValue({ outcome: 'foreign' })
    const res = makeResponse()

    const error = await refusal(controller.refresh(
      makeRequest({ 'sec-fetch-site': 'same-origin', cardinaltolkien: 'a.cloud.tolkien' }, { [COOKIE_NAME]: 'x' }),
      res,
    ))

    expect(error).toBeInstanceOf(UnauthorizedException)
    expect(cloudUserService.getCardinalCloudUser).not.toHaveBeenCalled()
    expect(res.clearCookie).not.toHaveBeenCalled()
  })
})

describe('LoginController.login cookies', () => {
  it('sets the refresh cookie for a same-site login', async () => {
    const { controller } = makeDeps()
    const res = makeResponse()

    await controller.login({ userId: 'guest' }, CardinalApp.MUSIC, makeRequest({ 'sec-fetch-site': 'same-origin' }), res)

    expect(res.cookie).toHaveBeenCalledWith(COOKIE_NAME, 'refresh.tolkien', expect.objectContaining({
      httpOnly: true,
      sameSite: 'lax',
      path: '/api/v1/auth',
    }))
  })

  it('sets the refresh cookie when no browser signal says otherwise', async () => {
    const { controller } = makeDeps()
    const res = makeResponse()

    await controller.login({ userId: 'guest' }, CardinalApp.MUSIC, makeRequest(), res)

    expect(res.cookie).toHaveBeenCalled()
  })

  it('sets no cookie for a cross-site login, and still answers the session', async () => {
    const { controller } = makeDeps()
    const res = makeResponse()

    const result = await controller.login(
      { cardinalJWT: 'a.cloud.tolkien' },
      CardinalApp.MUSIC,
      makeRequest({ 'sec-fetch-site': 'cross-site' }),
      res,
    )

    expect(res.cookie).not.toHaveBeenCalled()
    expect(result).toMatchObject({ JWT: 'access.tolkien', scope: 'local' })
    expect(result).not.toHaveProperty('refreshToken')
  })

  it('falls back to the Origin against this server\'s own hostnames', async () => {
    const { controller } = makeDeps()
    const crossSite = makeResponse()
    const ownHost = makeResponse()

    await controller.login({ userId: 'guest' }, CardinalApp.MUSIC, makeRequest({ origin: 'https://music.cardinalapps.cloud' }), crossSite)
    await controller.login({ userId: 'guest' }, CardinalApp.MUSIC, makeRequest({ origin: 'https://abc123.connect.cardinalapps.host' }), ownHost)

    expect(crossSite.cookie).not.toHaveBeenCalled()
    expect(ownHost.cookie).toHaveBeenCalled()
  })
})
