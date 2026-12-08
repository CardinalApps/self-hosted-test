import { Transform } from 'class-transformer'
import { IsNumber, IsString, Min } from 'class-validator'

import { toNumber } from '../../../utils/transformers'

export class UpsertCinemaHistoryEntryDto {
  // The queue item being played, which is the key this viewing is upserted against
  @IsString()
  queueItemId: string

  @IsString()
  videoId: string

  @Transform(toNumber)
  @IsNumber()
  @Min(0)
  seconds: number
}
