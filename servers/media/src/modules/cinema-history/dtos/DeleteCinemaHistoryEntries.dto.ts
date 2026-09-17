import { Transform } from 'class-transformer'
import { ArrayNotEmpty, IsArray, IsBoolean, IsOptional, IsString } from 'class-validator'

import { toBoolean } from '../../../utils/transformers'

export class DeleteCinemaHistoryEntriesDto {
  @IsArray()
  @ArrayNotEmpty()
  @IsString({ each: true })
  @IsOptional()
  ids?: string[]

  // Clears the whole history of the calling user; ignored when ids are given
  @Transform(toBoolean)
  @IsBoolean()
  @IsOptional()
  all?: boolean = false
}
