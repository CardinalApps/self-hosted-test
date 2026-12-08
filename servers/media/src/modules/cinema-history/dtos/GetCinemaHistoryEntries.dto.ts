import { Transform } from 'class-transformer'
import { IsIn, IsOptional, IsString } from 'class-validator'

import { Pagination } from '../../../dtos/pagination.dto'

enum AllowedCinemaHistoryOrderBy {
  'createdAt' = 'createdAt',
  'updatedAt' = 'updatedAt',
}

export class GetCinemaHistoryEntriesDto extends Pagination {
  @Transform(({ value }) => String(value))
  @IsOptional()
  @IsString()
  @IsIn(Object.values(AllowedCinemaHistoryOrderBy))
  sort?: AllowedCinemaHistoryOrderBy = AllowedCinemaHistoryOrderBy.createdAt
}
