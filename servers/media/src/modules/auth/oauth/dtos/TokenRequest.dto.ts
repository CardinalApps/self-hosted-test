import { Allow } from 'class-validator'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'

import { ACCESS_TOKEN_TYPE, GRANT_TYPE } from '../types'

/*
 * Every field is checked by the token endpoint itself rather than by the validation pipe, so that
 * a malformed request is answered in the OAuth error shape a client library reads.
 */
export class TokenRequest {
  @Allow()
  @ApiProperty({ enum: Object.values(GRANT_TYPE) })
  grant_type: string

  @Allow()
  @ApiPropertyOptional({
    description: 'Token exchange only. The access token the Cardinal cloud issued for this server: a 5-minute RS256 JWT with <code>aud</code> naming this server\'s resource URI, <code>https://&lt;instanceId&gt;.connect.cardinalapps.host</code>.',
  })
  subject_token?: string

  @Allow()
  @ApiPropertyOptional({
    description: 'Token exchange only. Must be <code>urn:ietf:params:oauth:token-type:access_token</code>.',
    enum: [ACCESS_TOKEN_TYPE],
  })
  subject_token_type?: string

  @Allow()
  @ApiPropertyOptional({
    description: 'Token exchange only. Optional; when sent, must be <code>urn:ietf:params:oauth:token-type:access_token</code>.',
    enum: [ACCESS_TOKEN_TYPE],
  })
  requested_token_type?: string

  @Allow()
  @ApiPropertyOptional({ description: 'Refresh only. The refresh token from the previous answer.' })
  refresh_token?: string
}
