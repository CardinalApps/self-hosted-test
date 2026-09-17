import { IsString } from 'class-validator'

export class GetMovieDto {
  @IsString()
  id: string
}
