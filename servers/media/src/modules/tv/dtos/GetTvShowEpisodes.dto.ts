import { Transform } from 'class-transformer'
import { IsIn, IsNumber, IsOptional, IsString } from 'class-validator'

import { Pagination } from '../../../dtos/pagination.dto'
import { toNumber } from '../../../utils/transformers'

enum AllowedTvEpisodesOrderBy {
  'number' = 'number',
  'createdAt' = 'createdAt',
  'airDate' = 'airDate',
}

export class GetTvShowEpisodesDto extends Pagination {
  @Transform(({ value }) => String(value))
  @IsOptional()
  @IsString()
  @IsIn(Object.values(AllowedTvEpisodesOrderBy))
  orderBy?: AllowedTvEpisodesOrderBy = AllowedTvEpisodesOrderBy.number

  // The season number, not its id. Season 0 is the specials season.
  @Transform((params) => (params.value === undefined ? undefined : toNumber(params)))
  @IsOptional()
  @IsNumber()
  season?: number
}
