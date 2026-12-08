import { IsString } from 'class-validator'

export class StreamCinemaVideoDto {
  @IsString()
  videoId: string
}
