import { Transform } from 'class-transformer'
import { IsArray, IsOptional } from 'class-validator'

import { Pagination } from '../../../dtos/pagination.dto'
import { toArrayOfStrings } from '../../../utils/transformers'

export class GetRecentlyAddedTvDto extends Pagination {
  @Transform(toArrayOfStrings)
  @IsArray()
  @IsOptional()
  libraries?: string[]
}
