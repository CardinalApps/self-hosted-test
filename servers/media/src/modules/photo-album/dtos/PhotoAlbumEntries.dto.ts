import { ArrayNotEmpty, IsArray, IsInt, Min } from 'class-validator'

/**
 * Body for the album-side entry writes. Photos are addressed by their numeric
 * row IDs, matching the `photoAlbums` array that `PATCH /photo/:id` takes.
 */
export class PhotoAlbumEntriesBodyDto {
  @IsArray()
  @ArrayNotEmpty()
  @IsInt({ each: true })
  @Min(1, { each: true })
  photos: number[]
}

export class SetFeaturedPhotoBodyDto {
  @IsInt()
  @Min(1)
  photo: number
}
