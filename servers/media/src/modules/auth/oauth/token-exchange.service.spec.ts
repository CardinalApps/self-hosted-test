import { ServiceUnavailableException } from '@nestjs/common'
import { AccessTokenError } from '@cardinalapps/oauth-resource/dist/cjs'

import { TokenExchangeService } from './token-exchange.service'
import { OAuthTokenError } from './types'
import { CLOCK_SKEW_SEC } from './cloud-token-verifier.service'
import { SESSION_ORIGIN } from '../types'
import { LoginRefusal } from '../login-refusal'
import { CardinalApp } from '../../../utils/apps'

const CLOUD_ID = '5a3f6c1e-0d2b-4c8e-9f7a-1b2c3d4e5f60'
const USER = { userId: 'local-1', cardinalId: CLOUD_ID, enabled: true }

function principal(claims: Record<string, unknown> = {}, overrides: Record<string, unknown> = {}) {
  return {
    sub: CLOUD_ID,
    clientId: 'cca_roku',
    scopes: ['video'],
    tokenId: 'jti-1',
    expiresAt: Math.floor(Date.now() / 1000) + 300,
    claims: { first_party: true, ...claims },
    ...overrides,
  }
}

function makeService(options: {
  verify?: jest.Mock,
  redeemOnce?: jest.Mock,
  admit?: jest.Mock,
  find?: jest.Mock,
  spend?: jest.Mock,
  user?: unknown,
} = {}) {
  const deps = {
    verifier: { verify: options.verify ?? jest.fn().mockResolvedValue(principal()) },
    redeemedTokens: { redeemOnce: options.redeemOnce ?? jest.fn().mockResolvedValue(true) },
    ssoStrategy: { admitCloudAccount: options.admit ?? jest.fn().mockResolvedValue(USER) },
    tokenService: { createAccessToken: jest.fn().mockResolvedValue('local.access.jwt') },
    refreshTokens: {
      issue: jest.fn().mockResolvedValue('cms_rt_new'),
      find: options.find ?? jest.fn().mockResolvedValue(null),
      spend: options.spend ?? jest.fn().mockResolvedValue({ ok: true, token: 'cms_rt_next' }),
      revokeFamily: jest.fn().mockResolvedValue(undefined),
    },
    userService: {
      getUserByLocalId: jest.fn().mockResolvedValue(options.user === undefined ? USER : options.user),
      cleanseUserObject: jest.fn((user) => user),
    },
  }

  const service = new TokenExchangeService(
    deps.verifier as never,
    deps.redeemedTokens as never,
    deps.ssoStrategy as never,
    deps.tokenService as never,
    deps.refreshTokens as never,
    deps.userService as never,
  )

  return { service, ...deps }
}

async function refusal(promise: Promise<unknown>): Promise<{ status: number, body: Record<string, unknown> }> {
  try {
    await promise
  } catch (error) {
    expect(error).toBeInstanceOf(OAuthTokenError)
    return { status: error.getStatus(), body: error.getResponse() }
  }
  throw new Error('Expected a refusal')
}

describe('TokenExchangeService.exchange', () => {
  it('signs the account in and answers in the RFC 8693 shape', async () => {
    const { service, ssoStrategy, tokenService, refreshTokens } = makeService()

    const response = await service.exchange('cloud.access.token')

    expect(ssoStrategy.admitCloudAccount).toHaveBeenCalledWith(CLOUD_ID, CardinalApp.CINEMA)
    expect(tokenService.createAccessToken).toHaveBeenCalledWith('local-1', undefined, SESSION_ORIGIN.CLOUD_TOKEN_EXCHANGE)
    expect(refreshTokens.issue).toHaveBeenCalledWith(USER, { cardinalId: CLOUD_ID, clientId: 'cca_roku' })
    expect(response).toEqual({
      access_token: 'local.access.jwt',
      issued_token_type: 'urn:ietf:params:oauth:token-type:access_token',
      token_type: 'Bearer',
      expires_in: 900,
      refresh_token: 'cms_rt_new',
      user: USER,
    })
  })

  it('admits a music token through the Music app\'s login, and a video token through Cinema\'s', async () => {
    const music = makeService({ verify: jest.fn().mockResolvedValue(principal({}, { scopes: ['music'] })) })
    await music.service.exchange('cloud.access.token')
    expect(music.ssoStrategy.admitCloudAccount).toHaveBeenCalledWith(CLOUD_ID, CardinalApp.MUSIC)

    const video = makeService({ verify: jest.fn().mockResolvedValue(principal({}, { scopes: ['video'] })) })
    await video.service.exchange('cloud.access.token')
    expect(video.ssoStrategy.admitCloudAccount).toHaveBeenCalledWith(CLOUD_ID, CardinalApp.CINEMA)
  })

  it('answers 401 for a token the verifier refuses, before anything else', async () => {
    const { service, redeemedTokens, ssoStrategy } = makeService({
      verify: jest.fn().mockRejectedValue(AccessTokenError.invalid('expired', 'token expired')),
    })

    const { status, body } = await refusal(service.exchange('cloud.access.token'))

    expect(status).toBe(401)
    expect(body.error).toBe('invalid_grant')
    expect(redeemedTokens.redeemOnce).not.toHaveBeenCalled()
    expect(ssoStrategy.admitCloudAccount).not.toHaveBeenCalled()
  })

  it('answers 503 when the cloud keys are unavailable', async () => {
    const { service } = makeService({
      verify: jest.fn().mockRejectedValue(AccessTokenError.unavailable('no keys')),
    })

    const { status, body } = await refusal(service.exchange('cloud.access.token'))

    expect(status).toBe(503)
    expect(body.error).toBe('temporarily_unavailable')
  })

  it.each([
    ['first_party is false', principal({ first_party: false })],
    ['first_party is absent', principal({ first_party: undefined })],
    ['first_party is not a boolean', principal({ first_party: 'true' })],
    ['the token carries neither music nor video', principal({}, { scopes: ['openid'] })],
    ['the token carries a narrower music scope only', principal({}, { scopes: ['music:read'] })],
    ['the token has no jti', principal({}, { tokenId: null })],
  ])('refuses the token when %s', async (_, verified) => {
    const { service, redeemedTokens, ssoStrategy } = makeService({ verify: jest.fn().mockResolvedValue(verified) })

    const { status, body } = await refusal(service.exchange('cloud.access.token'))

    expect(status).toBe(400)
    expect(body.error).toBe('invalid_grant')
    expect(redeemedTokens.redeemOnce).not.toHaveBeenCalled()
    expect(ssoStrategy.admitCloudAccount).not.toHaveBeenCalled()
  })

  // Until the token could no longer pass verification, clock skew included
  it('remembers the jti until the token expires, and refuses a replay', async () => {
    const verified = principal()
    const { service, redeemedTokens, ssoStrategy } = makeService({
      verify: jest.fn().mockResolvedValue(verified),
      redeemOnce: jest.fn().mockResolvedValue(false),
    })

    const { status, body } = await refusal(service.exchange('cloud.access.token'))

    expect(redeemedTokens.redeemOnce).toHaveBeenCalledWith('jti-1', new Date((verified.expiresAt + CLOCK_SKEW_SEC) * 1000))
    expect(status).toBe(400)
    expect(body.error).toBe('invalid_grant')
    expect(ssoStrategy.admitCloudAccount).not.toHaveBeenCalled()
  })

  it('reports an account the server will not admit as invalid_grant', async () => {
    const { service, refreshTokens } = makeService({
      admit: jest.fn().mockRejectedValue(new LoginRefusal('You need an invitation from this server\'s owner to join it.')),
    })

    const { status, body } = await refusal(service.exchange('cloud.access.token'))

    expect(status).toBe(400)
    expect(body).toEqual({ error: 'invalid_grant', error_description: 'You need an invitation from this server\'s owner to join it.' })
    expect(refreshTokens.issue).not.toHaveBeenCalled()
  })

  it('does not repeat an error that is not a refusal', async () => {
    const { service } = makeService({
      admit: jest.fn().mockRejectedValue(new Error('SQLITE_ERROR: no such table: user')),
    })

    const { status, body } = await refusal(service.exchange('cloud.access.token'))

    expect(status).toBe(400)
    expect(body).toEqual({ error: 'invalid_grant', error_description: 'This account cannot sign in to this server.' })
  })

  it('reports an unreachable cloud during admission as temporarily unavailable', async () => {
    const { service } = makeService({
      admit: jest.fn().mockRejectedValue(new ServiceUnavailableException({ code: 'cloud_unavailable' })),
    })

    const { status, body } = await refusal(service.exchange('cloud.access.token'))

    expect(status).toBe(503)
    expect(body.error).toBe('temporarily_unavailable')
  })

  it('refuses an account that is disabled on this server', async () => {
    const { service, refreshTokens, tokenService } = makeService({
      admit: jest.fn().mockResolvedValue({ ...USER, enabled: false }),
    })

    const { status, body } = await refusal(service.exchange('cloud.access.token'))

    expect(status).toBe(400)
    expect(body.error).toBe('invalid_grant')
    expect(tokenService.createAccessToken).not.toHaveBeenCalled()
    expect(refreshTokens.issue).not.toHaveBeenCalled()
  })
})

describe('TokenExchangeService.refresh', () => {
  const stored = { familyId: 'family-1', userId: 'local-1', cardinalId: CLOUD_ID, clientId: 'cca_roku', tokenHash: 'hash' }

  it('rotates the refresh token and issues an access token for the same kind of session', async () => {
    const { service, tokenService, refreshTokens } = makeService({ find: jest.fn().mockResolvedValue(stored) })

    const response = await service.refresh('cms_rt_old')

    expect(refreshTokens.spend).toHaveBeenCalledWith(stored)
    expect(tokenService.createAccessToken).toHaveBeenCalledWith('local-1', undefined, SESSION_ORIGIN.CLOUD_TOKEN_EXCHANGE)
    expect(response).toEqual({
      access_token: 'local.access.jwt',
      token_type: 'Bearer',
      expires_in: 900,
      refresh_token: 'cms_rt_next',
    })
  })

  it('refuses a refresh token it does not know', async () => {
    const { service } = makeService()

    const { status, body } = await refusal(service.refresh('cms_rt_unknown'))

    expect(status).toBe(400)
    expect(body.error).toBe('invalid_grant')
  })

  it('refuses a refresh token that could not be spent', async () => {
    const { service } = makeService({
      find: jest.fn().mockResolvedValue(stored),
      spend: jest.fn().mockResolvedValue({ ok: false, reason: 'reuse' }),
    })

    const { status, body } = await refusal(service.refresh('cms_rt_old'))

    expect(status).toBe(400)
    expect(body.error).toBe('invalid_grant')
  })

  it.each([
    ['the account was deleted', null],
    ['the account was disabled', { ...USER, enabled: false }],
    ['the account was unlinked from the cloud account that signed in', { ...USER, cardinalId: null }],
  ])('ends the whole session when %s', async (_, user) => {
    const { service, refreshTokens } = makeService({ find: jest.fn().mockResolvedValue(stored), user })

    const { status, body } = await refusal(service.refresh('cms_rt_old'))

    expect(status).toBe(400)
    expect(body.error).toBe('invalid_grant')
    expect(refreshTokens.revokeFamily).toHaveBeenCalledWith('family-1')
    expect(refreshTokens.spend).not.toHaveBeenCalled()
  })
})

describe('TokenExchangeService.revoke', () => {
  const stored = { familyId: 'family-1', userId: 'local-1', cardinalId: CLOUD_ID, clientId: 'cca_roku', tokenHash: 'hash' }

  it('ends the whole session the refresh token belongs to', async () => {
    const { service, refreshTokens } = makeService({ find: jest.fn().mockResolvedValue(stored) })

    await service.revoke('cms_rt_old')

    expect(refreshTokens.revokeFamily).toHaveBeenCalledWith('family-1')
  })

  // RFC 7009: an unknown token is not an error, so the answer reveals nothing
  it('accepts a token it does not know without revoking anything', async () => {
    const { service, refreshTokens } = makeService()

    await expect(service.revoke('cms_rt_unknown')).resolves.toBeUndefined()
    expect(refreshTokens.revokeFamily).not.toHaveBeenCalled()
  })
})
