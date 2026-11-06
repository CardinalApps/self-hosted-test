import * as fs from 'fs'
import {
  Controller,
  Get,
  Header,
  Query,
  NotFoundException,
  Param,
  Req,
  Res,
  StreamableFile,
} from '@nestjs/common'
import {
  ApiParam,
  ApiTags,
} from '@nestjs/swagger'
import { Request, Response } from 'express'

import { MusicRelease } from './music-release.entity'
import { MusicReleaseService } from './music-release.service'

import { GetMusicReleaseDto } from './dtos/GetMusicRelease.dto'
import { GetMusicReleasesDto } from './dtos/GetMusicReleases.dto'

import { CurrentUser } from '../../decorators/CurrentUser.decorator'
import { EventService } from '../event/event.service'
import { GetMusicReleaseCover } from './dtos/GetMusicReleaseCover.dto'
import { getAppDir } from '../../utils/env'
import { fileExists } from '../../utils/file'
import { StandardEndpoint } from '../../decorators/StandardEndpoint.decorator'

@Controller()
@ApiTags('Music')
export class MusicReleaseController {
  constructor(
    private readonly musicReleaseService: MusicReleaseService,
    private readonly eventService: EventService,
  ) {}

  /**
   * Get a music release.
   */
  @Get('/music/release/:id')
  @StandardEndpoint({
    summary: 'Get a single music release.',
    capabilities: ['MusicReleases.Read'],
  })
  async getMusicArtist(
    @CurrentUser() user,
    @Param() { id }: { id: string },
    @Query() { artists, tracks, genres, thumbnails }: GetMusicReleaseDto,
  ): Promise<MusicRelease> {
    const musicRelease = await this.musicReleaseService.get(id, {
      artists,
      genres,
      ...(tracks ? { tracks: { metadata: true, artists: true } } : false),
      thumbnails,
    }, user)

    if (!musicRelease) {
      throw new NotFoundException()
    }

    return musicRelease
  }

  /**
   * Get the users music releases.
   */
  @Get('/music/releases')
  @StandardEndpoint({
    summary: 'Query music releases.',
    capabilities: ['MusicReleases.Read'],
  })
  async getMusicReleases(@CurrentUser() user, @Query() query: GetMusicReleasesDto): Promise<[MusicRelease[], number]> {
    return await this.musicReleaseService.query(query, user)
  }

  /**
   * Returns the blob data of a release cover. Supports numeric row ID and musicReleaseId col.
   */
  @Get('/music/releases/:id/cover')
  @Header('Cache-Control', 'private, no-cache')
  @StandardEndpoint({
    summary: 'Get the cover image of a release.',
    capabilities: ['MusicReleases.Read'],
  })
  @ApiParam({ name: 'id', type: String, description: 'The release to address, given as either its numeric row ID or its UUID release ID.' })
  async getReleaseCoverBlob(
    @Param('id') id: string,
    @Query() query: GetMusicReleaseCover,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile | undefined> {
    const release = await this.musicReleaseService.get(id, {
      thumbnails: true,
    })

    if (!release) {
      throw new NotFoundException('Release not found.')
    }

    const thumbnail = release.thumbnails?.find((thumb) => thumb.size === query.size)

    if (!thumbnail) {
      throw new NotFoundException('No thumbnail of this size found for this release.')
    }

    // thumbnailId is a fresh uuid every time this size is (re)created, so it doubles as a
    // content fingerprint - the client re-sends it as If-None-Match on the next request, and
    // an unchanged thumbnail short-circuits into a 304 instead of a full re-download.
    const etag = `"${thumbnail.thumbnailId}"`

    res.set('ETag', etag)
    res.set('Last-Modified', new Date(thumbnail.updatedAt).toUTCString())

    if (req.headers['if-none-match'] === etag) {
      res.status(304)
      return undefined
    }

    const thumbnailFile = getAppDir(thumbnail.relativeSrc)

    if (!(await fileExists(thumbnailFile))) {
      res.removeHeader('ETag')
      res.removeHeader('Last-Modified')
      throw new NotFoundException('The thumbnail file for this release is missing.')
    }

    const file = fs.createReadStream(thumbnailFile)

    const format = (thumbnail.format || 'jpeg').toLowerCase()
    const mimeType = format === 'png' ? 'image/png' : format === 'gif' ? 'image/gif' : 'image/jpeg'

    return new StreamableFile(file, { type: mimeType })
  }
}
