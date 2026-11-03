import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'

import { User } from '../../../user/user.entity'

export class TokenResponse {
  @ApiProperty({ description: 'A session access token of this server, sent as <code>Authorization: Bearer</code>. The same token <code>/auth/login</code> issues.' })
  access_token: string

  @ApiPropertyOptional({ description: 'Token exchange only. Always <code>urn:ietf:params:oauth:token-type:access_token</code>.' })
  issued_token_type?: string

  @ApiProperty({ enum: ['Bearer'] })
  token_type: 'Bearer'

  @ApiProperty({ description: 'Seconds until the access token expires.', example: 900 })
  expires_in: number

  @ApiProperty({ description: 'An opaque refresh token, prefixed <code>cms_rt_</code>. Single-use: every refresh returns its successor, which replaces it.' })
  refresh_token: string

  @ApiPropertyOptional({ description: 'Token exchange only. The local account signed in to.' })
  user?: Partial<User>
}
