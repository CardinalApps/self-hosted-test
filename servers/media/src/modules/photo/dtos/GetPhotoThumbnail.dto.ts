import { IsIn, IsOptional } from 'class-validator'

// A TS enum rather than a string-literal union, which the swagger plugin cannot document
export enum PhotoThumbnailSize {
  SMALL_NOCROP = 'small_nocrop',
  MEDIUM_NOCROP = 'medium_nocrop',
}

export class getPhotoThumbnailDto {
  @IsOptional()
  @IsIn(Object.values(PhotoThumbnailSize))
  size?: PhotoThumbnailSize = PhotoThumbnailSize.SMALL_NOCROP
}
