import { Transform } from 'class-transformer'
import { IsArray, IsInt, IsString, Min } from 'class-validator'

import { toString } from '../../../utils/transformers'

export class UpdatePhotoParamsDto {
  @Transform(toString)
  @IsString()
  id: string
}

export class UpdatePhotoBodyDto {
  // The album row IDs the photo should belong to after the update. An empty
  // array removes it from every album.
  @IsArray()
  @IsInt({ each: true })
  @Min(1, { each: true })
  photoAlbums: number[]
}
