import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common'
import { AccessTokenError, type AccessTokenPrincipal } from '@cardinalapps/oauth-resource/dist/cjs'

import { CloudTokenVerifier, CLOCK_SKEW_SEC } from './cloud-token-verifier.service'
import { RedeemedCloudTokenService } from './redeemed-cloud-token.service'
import { SessionRefreshTokenService } from './session-refresh-token.service'
import { ACCESS_TOKEN_TYPE, MEDIA_SERVER_SCOPES, type MediaServerScope, OAUTH_ERROR, OAuthTokenError } from './types'
import { TokenResponse } from './dtos/TokenResponse.dto'
import { CardinalSSOStrategy } from '../strategies/cardinal-sso.service'
import { ACCESS_TOKEN_LIFETIME_SEC, TokenService } from '../token.service'
import { SESSION_ORIGIN } from '../types'
import { LoginRefusal } from '../login-refusal'
import { UserService } from '../../user/user.service'
import { User } from '../../user/user.entity'
import { CardinalApp } from '../../../utils/apps'

// The app whose login capability admits the account, for each scope: Movies, TV and Cinema are the Cinema app's
const MEDIA_SERVER_SCOPE_APP: Record<MediaServerScope, CardinalApp> = {
  music: CardinalApp.MUSIC,
  video: CardinalApp.CINEMA,
}

const invalidGrant = (description: string, status = 400) =>
  new OAuthTokenError(status, OAUTH_ERROR.INVALID_GRANT, description)

const unavailable = (description: string) =>
  new OAuthTokenError(503, OAUTH_ERROR.TEMPORARILY_UNAVAILABLE, description)

/**
 * The two grants of the token endpoint: redeeming a cloud OAuth access token
 * for a session of this server (RFC 8693), and refreshing that session with its
 * rotating refresh token.
 */
@Injectable()
export class TokenExchangeService {
  constructor(
    private readonly verifier: CloudTokenVerifier,
    private readonly redeemedTokens: RedeemedCloudTokenService,
    private readonly ssoStrategy: CardinalSSOStrategy,
    private readonly tokenService: TokenService,
    private readonly refreshTokens: SessionRefreshTokenService,
    private readonly userService: UserService,
  ) {}

  async exchange(subjectToken: string): Promise<TokenResponse> {
    const principal = await this.verify(subjectToken)

    if (principal.claims.first_party !== true) {
      throw invalidGrant('The token was not issued to one of Cardinal\'s own apps.')
    }

    const scope = MEDIA_SERVER_SCOPES.find((candidate) => principal.scopes.includes(candidate))

    if (!scope) {
      throw invalidGrant(`The token carries none of the ${MEDIA_SERVER_SCOPES.join(' or ')} scopes.`)
    }

    if (!principal.tokenId) {
      throw invalidGrant('The token has no jti.')
    }

    // Burnt before admission, which has side effects of its own (an invitation claimed, an account created)
    const expiresAt = new Date((principal.expiresAt + CLOCK_SKEW_SEC) * 1000)
    if (!await this.redeemedTokens.redeemOnce(principal.tokenId, expiresAt)) {
      throw invalidGrant('The token has already been redeemed.')
    }

    const user = await this.admit(principal, MEDIA_SERVER_SCOPE_APP[scope])

    return {
      access_token: await this.createAccessToken(user),
      issued_token_type: ACCESS_TOKEN_TYPE,
      token_type: 'Bearer',
      expires_in: ACCESS_TOKEN_LIFETIME_SEC,
      refresh_token: await this.refreshTokens.issue(user, { cardinalId: principal.sub, clientId: principal.clientId }),
      user: this.userService.cleanseUserObject(user),
    }
  }

  async refresh(presented: string): Promise<TokenResponse> {
    const stored = await this.refreshTokens.find(presented)

    if (!stored) {
      throw invalidGrant('The refresh token is not valid.')
    }

    const user = await this.userService.getUserByLocalId(stored.userId)

    if (!user || user.enabled === false || (user.cardinalId ?? null) !== stored.cardinalId) {
      await this.refreshTokens.revokeFamily(stored.familyId)
      throw invalidGrant('The account this session belongs to can no longer sign in this way.')
    }

    const spent = await this.refreshTokens.spend(stored)

    if (spent.ok === false) {
      throw invalidGrant(spent.reason === 'expired' ? 'The refresh token has expired.' : 'The refresh token is not valid.')
    }

    return {
      access_token: await this.createAccessToken(user),
      token_type: 'Bearer',
      expires_in: ACCESS_TOKEN_LIFETIME_SEC,
      refresh_token: spent.token,
    }
  }

  // RFC 7009: ends the session a refresh token belongs to, and says nothing about a token it does not know
  async revoke(presented: string): Promise<void> {
    const stored = await this.refreshTokens.find(presented)

    if (stored) {
      await this.refreshTokens.revokeFamily(stored.familyId)
    }
  }

  /*
   * A refused token tells the client to get a new one from the cloud (401). Keys that could not be
   * fetched say nothing about the token (503): answering 401 would sign every app out whenever the
   * cloud is unreachable.
   */
  private async verify(subjectToken: string): Promise<AccessTokenPrincipal> {
    try {
      return await this.verifier.verify(subjectToken)
    } catch (error) {
      if (error instanceof AccessTokenError && error.kind === 'unavailable') {
        throw unavailable('The Cardinal cloud\'s signing keys could not be fetched.')
      }

      if (error instanceof AccessTokenError) {
        throw invalidGrant(`The token was refused (${error.code}).`, 401)
      }

      throw error
    }
  }

  private async admit(principal: AccessTokenPrincipal, app: CardinalApp): Promise<User> {
    let user: User

    try {
      user = await this.ssoStrategy.admitCloudAccount(principal.sub, app)
    } catch (error) {
      if (error instanceof ServiceUnavailableException) {
        throw unavailable('The Cardinal cloud could not be reached.')
      }

      if (error instanceof LoginRefusal) {
        Logger.warn(`A cloud token exchange was refused: ${error.message}`, 'Auth')
        throw invalidGrant(error.message)
      }

      Logger.error(`A cloud token exchange failed: ${error?.stack ?? error}`, 'Auth')
      throw invalidGrant('This account cannot sign in to this server.')
    }

    if (!user || user.enabled === false) {
      throw invalidGrant('This account is disabled on this server.')
    }

    return user
  }

  private async createAccessToken(user: User): Promise<string> {
    return await this.tokenService.createAccessToken(user.userId, undefined, SESSION_ORIGIN.CLOUD_TOKEN_EXCHANGE)
  }
}
