import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsBoolean, IsIn, IsOptional, IsString, Matches } from 'class-validator'

import { CinemaArtworkKind } from '../../cinema/enums'

export class ArtworkOptionsQueryDto {
  @ApiProperty({ enum: [CinemaArtworkKind.POSTER, CinemaArtworkKind.BACKDROP] })
  @IsIn([CinemaArtworkKind.POSTER, CinemaArtworkKind.BACKDROP])
  kind: CinemaArtworkKind
}

export class TvArtworkOwnerParamsDto {
  @ApiProperty({ enum: ['show', 'season'] })
  @IsIn(['show', 'season'])
  ownerType: 'show' | 'season'

  @ApiProperty()
  @IsString()
  id: string
}

export class TvArtworkKindParamsDto extends TvArtworkOwnerParamsDto {
  @ApiProperty({ enum: [CinemaArtworkKind.POSTER, CinemaArtworkKind.BACKDROP] })
  @IsIn([CinemaArtworkKind.POSTER, CinemaArtworkKind.BACKDROP])
  kind: CinemaArtworkKind
}

export class MovieArtworkKindParamsDto {
  @ApiProperty()
  @IsString()
  id: string

  @ApiProperty({ enum: [CinemaArtworkKind.POSTER, CinemaArtworkKind.BACKDROP] })
  @IsIn([CinemaArtworkKind.POSTER, CinemaArtworkKind.BACKDROP])
  kind: CinemaArtworkKind
}

export class SelectArtworkDto {
  @ApiPropertyOptional({ description: 'A Catalog artwork id from this title\'s options.' })
  @IsOptional()
  @Matches(/^art_[a-z0-9]+$/)
  catalogItemId?: string

  @ApiPropertyOptional({ description: 'True drops any pick and hands the kind back to the artwork jobs, which prefer files on disk.' })
  @IsOptional()
  @IsBoolean()
  automatic?: boolean
}

export class ArtworkOptionResponse {
  @ApiProperty({ example: 'art_3k2j9' })
  id: string

  @ApiProperty({ nullable: true, example: 'en' })
  language: string | null

  @ApiProperty({ nullable: true })
  width: number | null

  @ApiProperty({ nullable: true })
  height: number | null

  @ApiProperty({ enum: ['jpeg', 'png'] })
  format: string

  @ApiProperty({ description: 'Popularity among the provider\'s users.' })
  score: number

  @ApiProperty({ example: 'fanart' })
  provider: string

  @ApiProperty({ description: 'Path of a small preview on this server. Accepts the JWT as a query parameter, like the artwork images.' })
  previewUrl: string
}

export class CurrentArtworkResponse {
  @ApiProperty({ nullable: true, description: 'Where the current artwork came from (sidecar, embedded, extracted or provider), or null when there is none.' })
  source: string | null

  @ApiProperty({ nullable: true, description: 'The provider to credit, for provider artwork.' })
  provider: string | null

  @ApiProperty({ nullable: true })
  catalogItemId: string | null

  @ApiProperty({ description: 'Whether someone picked it. Picked artwork is left alone by the artwork jobs.' })
  picked: boolean
}

export class ArtworkProviderStatusResponse {
  @ApiProperty()
  id: string

  @ApiProperty({ enum: ['ok', 'not_found', 'unavailable', 'not_configured'] })
  status: string
}

export class ArtworkOptionsResponse {
  @ApiProperty({ enum: CinemaArtworkKind })
  kind: CinemaArtworkKind

  @ApiProperty({
    nullable: true,
    enum: ['disabled', 'no_id', 'unavailable'],
    description: 'Why there are no options: online artwork is off, the title has no id the Catalog takes, or the Catalog could not be reached. Null when options were fetched.',
  })
  reason: 'disabled' | 'no_id' | 'unavailable' | null

  @ApiProperty({ type: CurrentArtworkResponse })
  current: CurrentArtworkResponse

  @ApiProperty({ type: [ArtworkOptionResponse] })
  options: ArtworkOptionResponse[]

  @ApiProperty({ type: [ArtworkProviderStatusResponse] })
  providers: ArtworkProviderStatusResponse[]
}

export class ArtworkCreditResponse {
  @ApiProperty()
  id: string

  @ApiProperty()
  name: string

  @ApiProperty()
  url: string

  @ApiProperty({ nullable: true })
  logoUrl: string | null

  @ApiProperty({ description: 'Display as given wherever this provider\'s artwork is shown.' })
  attribution: string

  @ApiProperty({ nullable: true })
  contributeUrl: string | null
}
