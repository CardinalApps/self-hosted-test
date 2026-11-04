import { Type } from 'class-transformer'
import { IsIn, IsInt, IsNumber, IsOptional, IsString, Max, Min } from 'class-validator'

import type { AudioTarget, HlsMode, X264Preset } from './ffmpeg-args'

export class CreateHlsSessionDto {
  @IsString()
  videoId: string

  @IsIn(['remux', 'audio', 'full'])
  mode: HlsMode

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  audioStreamIndex?: number

  // Ignored by remux, which always copies the audio
  @IsOptional()
  @IsIn(['aac', 'ac3', 'eac3'])
  audioCodec?: AudioTarget

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  startSeconds?: number

  @IsOptional()
  @IsString()
  playerId?: string

  @IsOptional()
  @IsIn(['ultrafast', 'superfast', 'veryfast', 'faster', 'fast', 'medium'])
  preset?: X264Preset

  // How many segments FFmpeg may get ahead of the player before it is held back
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(2)
  @Max(2000)
  aheadSegments?: number
}
