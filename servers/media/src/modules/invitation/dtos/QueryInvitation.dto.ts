import { Transform } from 'class-transformer'
import { IsIn, IsOptional, IsString } from 'class-validator'

import { toString } from '../../../utils/transformers'

export const INVITATION_STATUSES = ['active', 'bound', 'claimed', 'expired', 'revoked'] as const

export class QueryInvitationDto {
  @Transform(toString)
  @IsOptional()
  @IsString()
  @IsIn(INVITATION_STATUSES)
  status?: typeof INVITATION_STATUSES[number]
}
