import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator'
import { ApiPropertyOptional } from '@nestjs/swagger'

import { Pagination } from '../../../dtos/pagination.dto'
import { MediaType } from '../../../utils/media'
import { MatchOverrideTarget } from '../enums'

export class GetMatchOverridesDto extends Pagination {
  @ApiPropertyOptional({ enum: [MediaType.MOVIES, MediaType.TV] })
  @IsOptional()
  @IsIn([MediaType.MOVIES, MediaType.TV])
  mediaType?: MediaType.MOVIES | MediaType.TV

  @ApiPropertyOptional({ enum: MatchOverrideTarget })
  @IsOptional()
  @IsIn(Object.values(MatchOverrideTarget))
  target?: MatchOverrideTarget

  @ApiPropertyOptional({ description: 'Only overrides whose path starts with this, e.g. `/Star Trek`.' })
  @IsOptional()
  @IsString()
  @MaxLength(4096)
  pathPrefix?: string
}
