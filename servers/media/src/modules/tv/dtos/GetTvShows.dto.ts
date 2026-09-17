import { Transform } from 'class-transformer'
import { IsArray, IsBoolean, IsIn, IsOptional, IsString } from 'class-validator'

import { Pagination } from '../../../dtos/pagination.dto'
import { toArrayOfStrings, toBoolean } from '../../../utils/transformers'

enum AllowedTvShowsOrderBy {
  'title' = 'title',
  'year' = 'year',
  'createdAt' = 'createdAt',
  'newestEpisodeAt' = 'newestEpisodeAt',
}

class TvShowsPagination extends Pagination {
  @Transform(({ value }) => String(value))
  @IsOptional()
  @IsString()
  @IsIn(Object.values(AllowedTvShowsOrderBy))
  orderBy?: AllowedTvShowsOrderBy = AllowedTvShowsOrderBy.title
}

export class GetTvShowsDto extends TvShowsPagination {
  @Transform(toBoolean)
  @IsOptional()
  @IsBoolean()
  genres?: boolean = false

  @Transform(toBoolean)
  @IsOptional()
  @IsBoolean()
  artwork?: boolean = false

  // The public id of a CinemaGenre
  @IsOptional()
  @IsString()
  genre?: string

  // Free text over the show's title and sort title
  @IsOptional()
  @IsString()
  q?: string

  @Transform(toBoolean)
  @IsOptional()
  @IsBoolean()
  favorites?: boolean = false

  @Transform(toArrayOfStrings)
  @IsArray()
  @IsOptional()
  libraries?: string[]
}
