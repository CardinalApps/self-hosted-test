import { Transform } from 'class-transformer'
import { IsArray, IsIn, IsOptional, IsString } from 'class-validator'

import { Pagination } from '../../../dtos/pagination.dto'
import { toArrayOfStrings } from '../../../utils/transformers'

enum AllowedTvEpisodesOrderBy {
  'createdAt' = 'createdAt',
  'airDate' = 'airDate',
}

export class GetTvEpisodesDto extends Pagination {
  @Transform(({ value }) => String(value))
  @IsOptional()
  @IsString()
  @IsIn(Object.values(AllowedTvEpisodesOrderBy))
  orderBy?: AllowedTvEpisodesOrderBy = AllowedTvEpisodesOrderBy.createdAt

  // The public id of a TvShow
  @IsOptional()
  @IsString()
  show?: string

  @Transform(toArrayOfStrings)
  @IsArray()
  @IsOptional()
  libraries?: string[]
}
