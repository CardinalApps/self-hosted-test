import { ApiPropertyOptional } from '@nestjs/swagger'
import { Transform } from 'class-transformer'
import { IsBoolean, IsInt, IsOptional, Max, Min } from 'class-validator'

import { toNumber } from '../../../utils/transformers'

export const STREAM_BITRATE_MIN = 32
export const STREAM_BITRATE_MAX = 320

/*
  A bare `?transcode` arrives as an empty string and means on. Unrecognised values are passed
  through untouched so IsBoolean rejects them, rather than quietly picking a side.
*/
const toQueryFlag = ({ value }) => {
  if (typeof value !== 'string') {
    return value
  }

  switch (value.toLowerCase()) {
    case '':
    case 'true':
    case '1':
      return true

    case 'false':
    case '0':
      return false

    default:
      return value
  }
}

export class StreamMusicTrackQueryDto {
  @ApiPropertyOptional({
    description: 'Transcode to MP3 on the fly. A bare `?transcode` turns it on, as do `true` and `1`; `false` and `0` turn it off. MP3 sources are always streamed directly.',
  })
  @Transform(toQueryFlag)
  @IsOptional()
  @IsBoolean()
  transcode?: boolean = false

  @ApiPropertyOptional({
    type: 'integer',
    description: 'Transcoding bitrate in kbps. Encoded at the nearest standard MP3 bitrate.',
  })
  @Transform(toNumber)
  @IsOptional()
  @IsInt()
  @Min(STREAM_BITRATE_MIN)
  @Max(STREAM_BITRATE_MAX)
  bitrate?: number = STREAM_BITRATE_MAX
}
