import * as fs from 'fs'
import {
  Controller,
  Get,
  Header,
  NotFoundException,
  Param,
  Query,
  Req,
  Res,
  StreamableFile,
} from '@nestjs/common'
import {
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiSecurity,
  ApiTags,
} from '@nestjs/swagger'
import { Request, Response } from 'express'

import { CinemaArtworkService } from './cinema-artwork.service'
import { CinemaArtwork } from './cinema-artwork.entity'
import { CinemaArtworkKind, CinemaArtworkOwnerType } from './enums'
import { GetCinemaArtworkDto, GetCinemaTvArtworkParamsDto } from './dtos/GetCinemaArtwork.dto'

import { StandardEndpoint } from '../../decorators/StandardEndpoint.decorator'
import { ApiSecurityTypes } from '../../guards/types'
import { getAppDir } from '../../utils/env'

@Controller()
@ApiTags('Cinema')
export class CinemaArtworkController {
  constructor(
    private readonly cinemaArtworkService: CinemaArtworkService,
  ) {}

  /**
   * Serve one rendered size of a movie's poster or backdrop.
   */
  @Get('/cinema/movie/:id/artwork')
  @Header('Cache-Control', 'private, no-cache')
  @StandardEndpoint({
    summary: 'Get a movie\'s artwork image.',
    description: 'Returns one rendered size of one kind of a movie\'s artwork, as an image.',
    capabilities: ['Movies.Read'],
  })
  @ApiSecurity(ApiSecurityTypes.LOCAL_USER_JWT_QUERY)
  @ApiOkResponse({ description: 'The artwork image.' })
  @ApiNotFoundResponse({ description: 'Possible reasons: No artwork of this kind and size exists for this movie.' })
  async getMovieArtwork(
    @Param('id') id: string,
    @Query() query: GetCinemaArtworkDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile | undefined> {
    return await this.serve(CinemaArtworkOwnerType.MOVIE, id, query, req, res)
  }

  /**
   * Serve one rendered size of a show's, season's or episode's artwork.
   */
  @Get('/cinema/tv/:ownerType/:id/artwork')
  @Header('Cache-Control', 'private, no-cache')
  @StandardEndpoint({
    summary: 'Get a show, season or episode artwork image.',
    description: 'Returns one rendered size of one kind of a show\'s, season\'s or episode\'s artwork, as an image.',
    capabilities: ['TVShows.Read'],
  })
  @ApiSecurity(ApiSecurityTypes.LOCAL_USER_JWT_QUERY)
  @ApiOkResponse({ description: 'The artwork image.' })
  @ApiNotFoundResponse({ description: 'Possible reasons: No artwork of this kind and size exists for this item.' })
  async getTvArtwork(
    @Param() { ownerType, id }: GetCinemaTvArtworkParamsDto,
    @Query() query: GetCinemaArtworkDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile | undefined> {
    return await this.serve(ownerType as unknown as CinemaArtworkOwnerType, id, query, req, res)
  }

  /**
   * An episode's image is a still; everything else defaults to its poster.
   */
  private defaultKind(ownerType: CinemaArtworkOwnerType): CinemaArtworkKind {
    return ownerType === CinemaArtworkOwnerType.EPISODE
      ? CinemaArtworkKind.STILL
      : CinemaArtworkKind.POSTER
  }

  /**
   * Streams one artwork thumbnail out of the cache, or answers 304 when the client has it.
   */
  private async serve(
    ownerType: CinemaArtworkOwnerType,
    ownerId: string,
    query: GetCinemaArtworkDto,
    req: Request,
    res: Response,
  ): Promise<StreamableFile | undefined> {
    const kind = query.kind ?? this.defaultKind(ownerType)
    const artwork = await this.cinemaArtworkService.get(ownerType, ownerId, kind, query.size)

    if (!artwork) {
      throw new NotFoundException('No artwork of this kind and size found for this item.')
    }

    // artworkId is a fresh uuid every time this size is (re)created, so it doubles as a content
    // fingerprint - the client re-sends it as If-None-Match and an unchanged image is a 304
    const etag = `"${artwork.artworkId}"`

    res.set('ETag', etag)
    res.set('Last-Modified', new Date(artwork.updatedAt).toUTCString())

    if (req.headers['if-none-match'] === etag) {
      res.status(304)
      return undefined
    }

    const file = fs.createReadStream(getAppDir(artwork.relativeSrc))

    return new StreamableFile(file, { type: this.mimeType(artwork) })
  }

  /**
   * The thumbnail renderer always writes jpeg, but the row records what it wrote.
   */
  private mimeType(artwork: CinemaArtwork): string {
    const format = (artwork.format || 'jpeg').toLowerCase()

    return format === 'png' ? 'image/png' : format === 'webp' ? 'image/webp' : 'image/jpeg'
  }
}
