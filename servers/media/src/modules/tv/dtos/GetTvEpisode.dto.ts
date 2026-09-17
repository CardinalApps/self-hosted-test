import { IsString } from 'class-validator'

export class GetTvEpisodeDto {
  @IsString()
  id: string
}
