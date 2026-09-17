import { Transform } from 'class-transformer'
import { ArrayMaxSize, ArrayNotEmpty, IsArray, IsString } from 'class-validator'

import { toArrayOfStrings } from '../../../utils/transformers'
import { MAX_HYDRATED_VIDEO_IDS } from '../types'

export class GetCinemaVideosDto {
  @Transform(toArrayOfStrings)
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(MAX_HYDRATED_VIDEO_IDS)
  @IsString({ each: true })
  ids: string[]
}
