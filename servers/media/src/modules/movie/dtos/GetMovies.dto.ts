import { Transform } from 'class-transformer'
import { IsArray, IsBoolean, IsIn, IsOptional, IsString } from 'class-validator'

import { Pagination } from '../../../dtos/pagination.dto'
import { toArrayOfStrings, toBoolean } from '../../../utils/transformers'

enum AllowedMoviesOrderBy {
  'title' = 'title',
  'year' = 'year',
  'createdAt' = 'createdAt',
}

class MoviesPagination extends Pagination {
  @Transform(({ value }) => String(value))
  @IsOptional()
  @IsString()
  @IsIn(Object.values(AllowedMoviesOrderBy))
  orderBy?: AllowedMoviesOrderBy = AllowedMoviesOrderBy.title
}

export class GetMoviesDto extends MoviesPagination {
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

  // Free text over the movie's title and sort title
  @IsOptional()
  @IsString()
  q?: string

  /**
   * True for movies the user has finished, false for the ones they have not. Omitted
   * leaves both in.
   */
  @Transform((params) => (params.value === undefined ? undefined : toBoolean(params)))
  @IsOptional()
  @IsBoolean()
  watched?: boolean

  @Transform(toBoolean)
  @IsOptional()
  @IsBoolean()
  favorites?: boolean = false

  @Transform(toArrayOfStrings)
  @IsArray()
  @IsOptional()
  libraries?: string[]
}
