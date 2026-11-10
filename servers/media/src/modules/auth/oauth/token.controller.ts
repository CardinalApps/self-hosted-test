import { Body, Controller, Header, HttpCode, Post } from '@nestjs/common'
import {
  ApiBadRequestResponse,
  ApiConsumes,
  ApiOkResponse,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'

import { StandardEndpoint } from '../../../decorators/StandardEndpoint.decorator'
import { TokenExchangeService } from './token-exchange.service'
import { TokenRequest } from './dtos/TokenRequest.dto'
import { RevokeRequest } from './dtos/RevokeRequest.dto'
import { TokenResponse } from './dtos/TokenResponse.dto'
import { ACCESS_TOKEN_TYPE, GRANT_TYPE, OAUTH_ERROR, OAuthTokenError } from './types'

const tokenEndpointDescription =
`The token endpoint for apps that cannot keep this server's cookie, such as Cardinal's TV and phone apps. Takes <code>application/x-www-form-urlencoded</code>. Errors follow RFC 6749 section 5.2: <code>{ error, error_description }</code>.

<strong>Signing in with a Cardinal Account</strong> (RFC 8693 token exchange): <code>grant_type=urn:ietf:params:oauth:grant-type:token-exchange</code>, <code>subject_token=&lt;cloud access token&gt;</code>, <code>subject_token_type=urn:ietf:params:oauth:token-type:access_token</code>. The subject token is the 5-minute access token the Cardinal cloud issues for this one server when the app refreshes its cloud session with <code>resource=https://&lt;instanceId&gt;.connect.cardinalapps.host</code>. This server verifies it against the cloud's published keys and refuses it unless it was issued to one of Cardinal's own apps (<code>first_party</code>), carries the <code>music</code> or <code>video</code> scope, and has never been redeemed here before. The Cardinal account is then admitted exactly as a Cardinal sign-in at <code>/auth/login</code> would admit it to the app that scope stands for, the Music app for <code>music</code> and the Cinema app for <code>video</code> (an existing linked account, or a new one with a free seat and an invitation), except that it can never claim a server that has no owner yet. The answer is this server's ordinary session for that account: what the session may do is decided by the account's role here, not by the cloud token's scopes.

<strong>Refreshing</strong>: <code>grant_type=refresh_token</code>, <code>refresh_token=&lt;the last refresh token&gt;</code>. Refresh tokens are opaque, stored hashed, and single-use: each refresh returns a successor that replaces the one sent. A client that lost an answer may send the replaced token again within 60 seconds, as long as its successor was never used. Anything else that sends a replaced token back ends the whole session. A refresh token lasts as long as the Session timeout setting (30 days when that setting is not a duration), counted from the refresh that issued it. However often it is refreshed, the session ends 7 days after the sign-in that started it, so the app trades a fresh cloud token at least weekly and a ban or revocation in the Cardinal cloud reaches this server within that time. The session also ends when the account is disabled, deleted or no longer linked to the Cardinal account that signed in.

To sign out, send the refresh token to <code>POST /auth/revoke</code>.

No <code>cardinal-app</code> header, cookie or <code>CardinalTolkien</code> header is needed here or with the session's access tokens. No cookie is set.`

/**
 * The OAuth token endpoint of this server, for native clients.
 */
@Controller()
@ApiTags('Authentication')
export class TokenController {
  constructor(private readonly tokenExchangeService: TokenExchangeService) {}

  @Post('/auth/token')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @Header('Pragma', 'no-cache')
  @StandardEndpoint({
    auth: false,
    manualCapabilities: ['MusicApp.Login', 'CinemaApp.Login'],
    manualCapabilitiesAreAllRequired: false,
    summary: 'Sign in with a Cardinal cloud access token, or refresh that session.',
    description: tokenEndpointDescription,
  })
  @ApiConsumes('application/x-www-form-urlencoded')
  @ApiOkResponse({ type: TokenResponse })
  @ApiBadRequestResponse({
    description: '<code>invalid_request</code>: a required field is missing, or <code>subject_token_type</code> or <code>requested_token_type</code> is not an access token. <code>unsupported_grant_type</code>: neither grant above. <code>invalid_grant</code>: the cloud token is valid but not acceptable here (not first-party, neither the <code>music</code> nor the <code>video</code> scope, no <code>jti</code>, already redeemed, or the account is not admitted: no seats, no invitation, a role without <code>MusicApp.Login</code> for <code>music</code> or <code>CinemaApp.Login</code> for <code>video</code>, disabled, or a server with no owner yet), or the refresh token is unknown, expired, replaced or revoked.',
  })
  @ApiUnauthorizedResponse({
    description: '<code>invalid_grant</code>: the cloud token failed verification (signature, issuer, audience, type, algorithm or expiry). The app should get a new one from the cloud.',
  })
  @ApiServiceUnavailableResponse({
    description: '<code>temporarily_unavailable</code>: the cloud\'s signing keys could not be fetched and none are stored (or the stored ones were last fetched more than 30 days ago), or the cloud could not be reached to claim an invitation. Nothing was redeemed when the keys were unavailable.',
  })
  async token(@Body() body: TokenRequest): Promise<TokenResponse> {
    const grantType = readField(body, 'grant_type')

    if (!grantType) {
      throw invalidRequest('grant_type is required.')
    }

    if (grantType === GRANT_TYPE.TOKEN_EXCHANGE) {
      const subjectToken = readField(body, 'subject_token')

      if (!subjectToken) {
        throw invalidRequest('subject_token is required.')
      }

      if (readField(body, 'subject_token_type') !== ACCESS_TOKEN_TYPE) {
        throw invalidRequest(`subject_token_type must be ${ACCESS_TOKEN_TYPE}.`)
      }

      const requestedTokenType = readField(body, 'requested_token_type')
      if (requestedTokenType && requestedTokenType !== ACCESS_TOKEN_TYPE) {
        throw invalidRequest(`requested_token_type must be ${ACCESS_TOKEN_TYPE}.`)
      }

      return await this.tokenExchangeService.exchange(subjectToken)
    }

    if (grantType === GRANT_TYPE.REFRESH_TOKEN) {
      const refreshToken = readField(body, 'refresh_token')

      if (!refreshToken) {
        throw invalidRequest('refresh_token is required.')
      }

      return await this.tokenExchangeService.refresh(refreshToken)
    }

    throw new OAuthTokenError(400, OAUTH_ERROR.UNSUPPORTED_GRANT_TYPE, `This server does not offer the ${grantType} grant.`)
  }

  @Post('/auth/revoke')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @StandardEndpoint({
    auth: false,
    summary: 'Sign out a session started at /auth/token.',
    description: 'RFC 7009 token revocation for the refresh tokens <code>/auth/token</code> issues. Takes <code>application/x-www-form-urlencoded</code>. Ends the whole session the token belongs to, including every token rotated from the same sign-in. Answers 200 whether or not the token was known, so the answer reveals nothing about it. Access tokens cannot be revoked here; they expire within 15 minutes.',
  })
  @ApiConsumes('application/x-www-form-urlencoded')
  @ApiOkResponse({ description: 'The session is over, or the token was not one this server knows.' })
  @ApiBadRequestResponse({ description: '<code>invalid_request</code>: <code>token</code> is missing or was sent more than once.' })
  async revoke(@Body() body: RevokeRequest): Promise<Record<string, never>> {
    const token = readField(body, 'token')

    if (!token) {
      throw invalidRequest('token is required.')
    }

    await this.tokenExchangeService.revoke(token)
    return {}
  }
}

// A field sent twice arrives as an array, which counts as malformed rather than as either value
function readField<T extends object>(body: T | undefined, name: keyof T & string): string | undefined {
  const value = body?.[name] as unknown
  if (value === undefined || value === '') return undefined
  if (typeof value !== 'string') throw invalidRequest(`${name} must be sent once.`)
  return value
}

function invalidRequest(description: string): OAuthTokenError {
  return new OAuthTokenError(400, OAUTH_ERROR.INVALID_REQUEST, description)
}
