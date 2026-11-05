import { IsIn, IsNotEmpty, IsString, MaxLength } from 'class-validator'
import { ApiProperty } from '@nestjs/swagger'

import { MediaType } from '../../../utils/media'

export class GetAppliedMatchOverridesDto {
  @ApiProperty({ enum: [MediaType.MOVIES, MediaType.TV] })
  @IsIn([MediaType.MOVIES, MediaType.TV])
  mediaType: MediaType.MOVIES | MediaType.TV

  @ApiProperty({ description: 'A file or folder, relative to the movies or TV folder.' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(4096)
  path: string
}
