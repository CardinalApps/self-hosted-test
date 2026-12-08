import { HttpException } from '@nestjs/common'

export const GRANT_TYPE = {
  TOKEN_EXCHANGE: 'urn:ietf:params:oauth:grant-type:token-exchange',
  REFRESH_TOKEN: 'refresh_token',
} as const

export const ACCESS_TOKEN_TYPE = 'urn:ietf:params:oauth:token-type:access_token'

// The scopes a cloud access token may carry to sign in here, one per app
export const MEDIA_SERVER_SCOPES = ['music', 'video'] as const

export type MediaServerScope = typeof MEDIA_SERVER_SCOPES[number]

export const OAUTH_ERROR = {
  INVALID_REQUEST: 'invalid_request',
  INVALID_GRANT: 'invalid_grant',
  UNSUPPORTED_GRANT_TYPE: 'unsupported_grant_type',
  TEMPORARILY_UNAVAILABLE: 'temporarily_unavailable',
} as const

export type OAuthErrorCode = typeof OAUTH_ERROR[keyof typeof OAUTH_ERROR]

/**
 * A refusal from the token endpoint, in the RFC 6749 section 5.2 body that
 * OAuth client libraries read rather than Nest's own error shape.
 */
export class OAuthTokenError extends HttpException {
  constructor(status: number, error: OAuthErrorCode, description: string) {
    super({ error, error_description: description }, status)
  }
}
