import { IsString } from 'class-validator'

export class GetTvShowDto {
  @IsString()
  id: string
}
