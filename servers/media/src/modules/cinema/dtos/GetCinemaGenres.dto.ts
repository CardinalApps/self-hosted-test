import { Transform } from 'class-transformer'
import { IsIn, IsOptional, IsString } from 'class-validator'

import { Pagination } from '../../../dtos/pagination.dto'

enum AllowedCinemaGenresOrderBy {
  'name' = 'name',
  'sortName' = 'sortName',
  'createdAt' = 'createdAt',
}

export class GetCinemaGenresDto extends Pagination {
  @Transform(({ value }) => String(value))
  @IsOptional()
  @IsString()
  @IsIn(Object.values(AllowedCinemaGenresOrderBy))
  orderBy?: AllowedCinemaGenresOrderBy = AllowedCinemaGenresOrderBy.sortName
}
