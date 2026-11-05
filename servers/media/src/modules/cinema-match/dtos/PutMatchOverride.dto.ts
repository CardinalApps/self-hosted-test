import { Transform, Type } from 'class-transformer'
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'

import { MediaType } from '../../../utils/media'
import { MatchOverrideTarget } from '../enums'

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value)

export class MatchOverrideMovieDto {
  @ApiProperty({ description: 'The movie\'s title.' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  title: string

  @ApiPropertyOptional({ description: 'The release year. Left out, the movie has no year.' })
  @IsOptional()
  @IsInt()
  year?: number

  @ApiPropertyOptional({ description: 'The edition, e.g. `Director\'s Cut`. Left out, the file has no edition.' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(200)
  edition?: string
}

export class MatchOverrideShowDto {
  @ApiProperty({ description: 'The show\'s title.' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  title: string

  @ApiPropertyOptional({ description: 'The year the show began. Left out, the show has no year.' })
  @IsOptional()
  @IsInt()
  year?: number
}

export class MatchOverrideEpisodeDto {
  @ApiProperty({ description: 'The season number. Season 0 holds the specials.' })
  @IsInt()
  @Min(0)
  @Max(9999)
  season: number

  @ApiProperty({ description: 'The episode number. Episodes named by their air date are numbered `YYYYMMDD`.' })
  @IsInt()
  @Min(0)
  @Max(99999999)
  episode: number

  @ApiPropertyOptional({ description: 'The last episode a multi-episode file holds.' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(99999999)
  endEpisode?: number
}

export class MatchOverrideIdsDto {
  @ApiPropertyOptional({ example: 'tt0105236' })
  @IsOptional()
  @Matches(/^tt\d{1,12}$/)
  imdb?: string

  @ApiPropertyOptional({ example: '500' })
  @IsOptional()
  @Matches(/^\d{1,12}$/)
  tmdb?: string

  @ApiPropertyOptional({ example: '72073' })
  @IsOptional()
  @Matches(/^\d{1,12}$/)
  tvdb?: string
}

export class PutMatchOverrideDto {
  @ApiProperty({ enum: [MediaType.MOVIES, MediaType.TV] })
  @IsIn([MediaType.MOVIES, MediaType.TV])
  mediaType: MediaType.MOVIES | MediaType.TV

  @ApiProperty({ enum: MatchOverrideTarget, description: 'A file, or a TV folder whose every file the override names the show of.' })
  @IsIn(Object.values(MatchOverrideTarget))
  target: MatchOverrideTarget

  @ApiProperty({ description: 'The file or folder, relative to the movies or TV folder, e.g. `/Star Trek DS9`.' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(4096)
  path: string

  @ApiPropertyOptional({ type: MatchOverrideMovieDto, description: 'The movie a movie file is. Movies only.' })
  @IsOptional()
  @ValidateNested()
  @Type(() => MatchOverrideMovieDto)
  movie?: MatchOverrideMovieDto

  @ApiPropertyOptional({ type: MatchOverrideShowDto, description: 'The show a TV file or folder belongs to. TV only.' })
  @IsOptional()
  @ValidateNested()
  @Type(() => MatchOverrideShowDto)
  show?: MatchOverrideShowDto

  @ApiPropertyOptional({ type: MatchOverrideEpisodeDto, description: 'The episode a TV file is. TV files only.' })
  @IsOptional()
  @ValidateNested()
  @Type(() => MatchOverrideEpisodeDto)
  episode?: MatchOverrideEpisodeDto

  @ApiPropertyOptional({ type: MatchOverrideIdsDto, description: 'Ids of the movie, or of the show.' })
  @IsOptional()
  @ValidateNested()
  @Type(() => MatchOverrideIdsDto)
  ids?: MatchOverrideIdsDto
}
