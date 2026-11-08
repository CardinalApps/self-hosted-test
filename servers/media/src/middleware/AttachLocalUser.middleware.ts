import { Injectable, NestMiddleware, Logger, GoneException, UnauthorizedException } from '@nestjs/common'
import { NextFunction } from 'express'

import { UserService } from '../modules/user/user.service'
import { TokenService } from '../modules/auth/token.service'
import { PersonalAccessTokenService } from '../modules/user/pat/personal-access-token.service'
import { AUTH_METHOD, PAT_ERROR_CODE } from '../modules/user/pat/types'

import {
  getJWTFromHeaders,
  getJWTFromQuery,
  getPersonalAccessTokenFromHeaders,
  getPersonalAccessTokenFromQuery,
} from '../utils/jwt'
import { denyAuthUncacheable } from './auth-cache-headers'

/*
 * A client asking for a session — login, refresh or token — or ending one at revoke may still carry the
 * access token it is about to replace or discard: expired after its fifteen minutes, or issued by another Media Server when a
 * Cardinal-hosted app moves between servers. That token says nothing about the user this request
 * is for, so on these routes one that fails verification is treated as absent rather than ending
 * the session the request exists to create.
 */
const SESSION_ROUTE = /\/auth\/(login|refresh|token|revoke)(\/|\?|$)/

export const isSessionRequest = (request: { originalUrl?: string, url?: string }): boolean =>
  SESSION_ROUTE.test(request.originalUrl ?? request.url ?? '')

/*
 * A transcode session's playlists, segments and DELETE are authorised by the session id in their
 * path. A player (a Roku Video node with HttpHeaders, say) may keep sending the access token it
 * started with long after its fifteen minutes; that must not turn a working stream into a 401.
 */
const TRANSCODE_MEDIA_ROUTE = /\/transcode\/sessions\/[\w-]+(\/([\w-]+\.m3u8|(video|audio-\d+)\/[^/?]+))?(\?|$)/

export const isTranscodeMediaRequest = (request: { originalUrl?: string, url?: string }): boolean =>
  TRANSCODE_MEDIA_ROUTE.test(request.originalUrl ?? request.url ?? '')

/**
 * This middleware reads the JWT in the Authorization header and verifies the
 * token if one is present. If the token is valid, the associated local user
 * will be loaded from the database and attached to the request object.
 *
 * If the client app is sending a legit token, but it doesn't map to an existing
 * user, assume that the user was deleted server-side and the client app now has
 * a stale session. This can easily happen during a factory reset.
 *
 * Expired tokens return 401 so the client can attempt a refresh. Tokens that
 * fail signature verification return 410 to force a full logout (signing secret
 * was rotated or the token was tampered with).
 */
@Injectable()
export class AttachLocalUserToRequest implements NestMiddleware {
  constructor(
    private readonly userService: UserService,
    private readonly tokenService: TokenService,
    private readonly personalAccessTokenService: PersonalAccessTokenService,
  ) {}

  async use(request, response, next: NextFunction): Promise<void> {
    const personalAccessToken = getPersonalAccessTokenFromHeaders(request.headers)
      ?? getPersonalAccessTokenFromQuery(request.query)

    if (personalAccessToken) {
      return await this.attachPersonalAccessTokenUser(personalAccessToken, request, response, next)
    }

    const localUserJWT = getJWTFromHeaders(request.headers) ?? getJWTFromQuery(request.query)

    // The token is optional
    if (!localUserJWT) {
      return next()
    }

    const tokenStatus = this.tokenService.verifyAccessToken(localUserJWT)

    if (tokenStatus !== 'valid' && (isSessionRequest(request) || isTranscodeMediaRequest(request))) {
      return next()
    }

    if (tokenStatus === 'expired') {
      // Tell the client to refresh — do not force a full logout
      denyAuthUncacheable(response)
      throw new UnauthorizedException('Token expired')
    }

    if (tokenStatus === 'invalid') {
      // Signing secret changed or token tampered — force client logout
      Logger.warn(`Invalid JWT: ${localUserJWT}`)
      denyAuthUncacheable(response)
      throw new GoneException()
    }

    const user = await this.userService.getUserByLocalJWT(localUserJWT)

    // Token is valid but user doesn't exist server-side.
    // Client apps will force a logout and clear their local data when they get this.
    if (!user) {
      denyAuthUncacheable(response)
      throw new GoneException()
    }

    request.user = user

    const sessionOrigin = this.tokenService.readSessionOrigin(localUserJWT)
    if (sessionOrigin) {
      request.sessionOrigin = sessionOrigin
    }

    next()
  }

  /**
   * Resolves a personal access token to its owner.
   *
   * Anything wrong with the token — unknown, revoked or expired — is a 401, not
   * the 410 the JWT path uses. A headless client has no session to be logged out
   * of, and the apps read 410 as an order to wipe local state.
   */
  private async attachPersonalAccessTokenUser(
    secret: string,
    request,
    response,
    next: NextFunction,
  ): Promise<void> {
    const token = await this.personalAccessTokenService.resolveActiveToken(secret)

    if (!token?.user) {
      denyAuthUncacheable(response)
      throw new UnauthorizedException({
        code: PAT_ERROR_CODE.PAT_INVALID,
        message: 'The personal access token is not valid.',
      })
    }

    request.user = token.user
    request.authMethod = AUTH_METHOD.PERSONAL_ACCESS_TOKEN

    // Bookkeeping only; the request does not wait on it and does not fail with it
    Promise.resolve(this.personalAccessTokenService.touchLastUsed(token.tokenId)).catch(() => {})

    next()
  }
}
