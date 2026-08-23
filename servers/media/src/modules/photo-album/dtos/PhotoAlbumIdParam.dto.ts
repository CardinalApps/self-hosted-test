import { Transform } from 'class-transformer'
import { IsString } from 'class-validator'

import { toString } from '../../../utils/transformers'

/**
 * The `:id` of every photo album route. Kept a string so that the album's UUID
 * is addressable alongside its row ID; the service decides which one it is.
 */
export class PhotoAlbumIdParamDto {
  @Transform(toString)
  @IsString()
  id: string
}
