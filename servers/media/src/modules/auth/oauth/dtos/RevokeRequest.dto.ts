import { Allow } from 'class-validator'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'

// Checked by the revocation endpoint itself, so a malformed request is answered in the OAuth error shape
export class RevokeRequest {
  @Allow()
  @ApiProperty({ description: 'A refresh token this server issued at <code>/auth/token</code>.' })
  token?: string

  @Allow()
  @ApiPropertyOptional({ description: 'Optional. Only refresh tokens can be revoked here.', enum: ['refresh_token'] })
  token_type_hint?: string
}
