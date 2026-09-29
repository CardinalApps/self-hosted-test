import { IsEnum, IsOptional, IsString } from 'class-validator'

import { CinemaArtworkKind } from '../enums'

/**
 * The rendered sizes the artwork job produces. These are the `ThumbnailSize` keys the photo
 * and album art thumbnails already use, rendered at cinema heights, plus a large size that
 * only backdrops come in.
 */
export enum CinemaArtworkSize {
  SMALL_NOCROP = 'small_nocrop',
  MEDIUM_NOCROP = 'medium_nocrop',
  LARGE_NOCROP = 'large_nocrop',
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

  @IsOptional()
  @IsEnum(CinemaArtworkSize)
  size?: CinemaArtworkSize = CinemaArtworkSize.SMALL_NOCROP
}

export class GetCinemaTvArtworkParamsDto {
  @IsEnum(CinemaTvArtworkOwnerType)
  ownerType: CinemaTvArtworkOwnerType

  @IsString()
  id: string
}
