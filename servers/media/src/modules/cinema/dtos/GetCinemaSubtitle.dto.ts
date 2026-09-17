import { IsString } from 'class-validator'

export class GetCinemaSubtitleParamsDto {
  @IsString()
  videoId: string
}

export class GetCinemaSubtitleQueryDto {
  // The bare file name of a subtitle sitting next to the video; validated against it server side
  @IsString()
  file: string
}
