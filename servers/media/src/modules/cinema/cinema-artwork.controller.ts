import * as fs from 'fs'
import {
  Controller,
  Get,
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
import { CinemaArtworkRenderService, closestRendered } from './cinema-artwork-render.service'
import { ArtworkRung, EAGER_RUNGS, snapRung } from './artwork-layout'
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
    private readonly cinemaArtworkRenderService: CinemaArtworkRenderService,
  ) {}

  /**
   * Serve one rendered size of a movie's poster or backdrop.
   */
  @Get('/cinema/movie/:id/artwork')
  @StandardEndpoint({
    summary: 'Get a movie\'s artwork image.',
    description: 'Returns one size of one kind of a movie\'s artwork, as an image. Ask for a size, or for the width or height the image will be drawn at (`w`, `h`), which is rounded up to the next size. Sizes not rendered yet are rendered on the first request. With `v` set to the kind\'s version (the artworkId of its small_nocrop row), the response may be cached for a year.',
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
  @StandardEndpoint({
    summary: 'Get a show, season or episode artwork image.',
    description: 'Returns one size of one kind of a show\'s, season\'s or episode\'s artwork, as an image. Sizes, `w`, `h` and `v` work as on the movie route.',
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
   * Streams one artwork size out of the cache, rendering it first if it has never been asked for,
   * or answers 304 when the client has it.
   */
  private async serve(
    ownerType: CinemaArtworkOwnerType,
    ownerId: string,
    query: GetCinemaArtworkDto,
    req: Request,
    res: Response,
  ): Promise<StreamableFile | undefined> {
    const kind = query.kind ?? this.defaultKind(ownerType)
    const rows = (await this.cinemaArtworkService.getAllForOwner(ownerType, ownerId)).filter((row) => row.kind === kind)

    if (!rows.length) {
      throw new NotFoundException('No artwork of this kind found for this item.')
    }

    const rung = this.rungFor(kind, query, rows)
    const artwork = rows.find((row) => row.size === rung)
      ?? (EAGER_RUNGS.includes(rung) ? null : await this.cinemaArtworkRenderService.render(ownerType, ownerId, kind, rung, rows))
      ?? closestRendered(rows, rung)

    if (!artwork) {
      throw new NotFoundException('No artwork of this kind and size found for this item.')
    }

    // Every row of a kind is replaced together when its source changes, so the small row's id versions the kind
    const version = rows.find((row) => row.size === 'small_nocrop')?.artworkId
    res.set('Cache-Control', query.v && query.v === version ? 'private, max-age=31536000, immutable' : 'private, no-cache')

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

  /*
   * A named size, or the size that fits a width or height, judged by the shape of the image this
   * owner actually has.
   */
  private rungFor(kind: CinemaArtworkKind, query: GetCinemaArtworkDto, rows: CinemaArtwork[]): ArtworkRung {
    if (query.size) {
      return query.size as ArtworkRung
    }
    if (!query.w && !query.h) {
      return 'small_nocrop'
    }
    const shaped = rows.find((row) => row.width && row.height)
    const aspect = shaped ? (shaped.width as number) / (shaped.height as number) : 2 / 3
    return snapRung(kind, { w: query.w, h: query.h }, aspect)
  }

  /**
   * The row records what the renderer wrote.
   */
  private mimeType(artwork: CinemaArtwork): string {
    const format = (artwork.format || 'jpeg').toLowerCase()

    return format === 'png' ? 'image/png' : format === 'webp' ? 'image/webp' : 'image/jpeg'
  }
}
