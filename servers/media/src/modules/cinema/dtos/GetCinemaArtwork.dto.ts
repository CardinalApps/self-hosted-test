import { Type } from 'class-transformer'
import { IsEnum, IsInt, IsOptional, IsString, Max, Min } from 'class-validator'

import { CinemaArtworkKind } from '../enums'

/**
 * The rendered sizes, smallest first. The artwork jobs render small and medium; the rest are
 * rendered the first time a client asks for them. See `artwork-layout.ts` for each kind's caps.
 */
export enum CinemaArtworkSize {
  XSMALL_NOCROP = 'xsmall_nocrop',
  SMALL_NOCROP = 'small_nocrop',
  MEDIUM_NOCROP = 'medium_nocrop',
  LARGE_NOCROP = 'large_nocrop',
  XLARGE_NOCROP = 'xlarge_nocrop',
}

/**
 * The owners a TV artwork request can address. A movie has its own route.
 */
export enum CinemaTvArtworkOwnerType {
  SHOW = 'show',
  SEASON = 'season',
  EPISODE = 'episode',
}

export class GetCinemaArtworkDto {
  @IsOptional()
  @IsEnum(CinemaArtworkKind)
  kind?: CinemaArtworkKind

  // When neither `w` nor `h` is sent, small
  @IsOptional()
  @IsEnum(CinemaArtworkSize)
  size?: CinemaArtworkSize

  // The width the client will draw at, rounded up to the next size
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10000)
  w?: number

  // The height the client will draw at, rounded up to the next size
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10000)
  h?: number

  // The kind's version (the artworkId of its small size). When it matches, the image is cached for a year.
  @IsOptional()
  @IsString()
  v?: string
}

export class GetCinemaTvArtworkParamsDto {
  @IsEnum(CinemaTvArtworkOwnerType)
  ownerType: CinemaTvArtworkOwnerType

  @IsString()
  id: string
}
