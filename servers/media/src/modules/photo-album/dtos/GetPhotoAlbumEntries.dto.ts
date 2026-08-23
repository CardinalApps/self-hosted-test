import { Transform } from 'class-transformer'
import { IsBoolean, IsString, IsOptional, IsIn } from 'class-validator'

import { Pagination } from '../../../dtos/pagination.dto'

enum AllowedPhotosOrderBy {
  'createdAt' = 'createdAt',
  'modifiedAt' = 'modifiedAt',
}

class PhotoAlbumEntriesPagination extends Pagination {
  @Transform(({ value }) => String(value))
  @IsOptional()
  @IsString()
  @IsIn(Object.values(AllowedPhotosOrderBy))
  orderBy?: AllowedPhotosOrderBy = AllowedPhotosOrderBy.createdAt
}

export class GetPhotoAlbumEntriesDto extends PhotoAlbumEntriesPagination {
  @Transform(({ value }) => value?.toLowerCase() === 'true')
  @IsOptional()
  @IsBoolean()
  joinPhoto?: boolean = false

  @Transform(({ value }) => value?.toLowerCase() === 'true')
  @IsOptional()
  @IsBoolean()
  joinPhotoAlbum?: boolean = false

  @Transform(({ value }) => value?.toLowerCase() === 'true')
  @IsOptional()
  @IsBoolean()
  featured?: boolean
}
