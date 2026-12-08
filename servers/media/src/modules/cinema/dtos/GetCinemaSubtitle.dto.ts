import { Type } from 'class-transformer'
import { IsInt, IsString, Min } from 'class-validator'

export class GetCinemaSubtitleParamsDto {
  @IsString()
  videoId: string
}

export class GetCinemaSubtitleQueryDto {
  // The bare file name of a subtitle sitting next to the video; validated against it server side
  @IsString()
  file: string
}

export class GetEmbeddedSubtitleParamsDto {
  @IsString()
  videoId: string

  // The streamIndex of a text subtitle track in the video file
  @Type(() => Number)
  @IsInt()
  @Min(0)
  streamIndex: number
}
