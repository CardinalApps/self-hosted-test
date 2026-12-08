import * as fs from 'fs'
import { Readable, Transform } from 'stream'
import {
  Controller,
  Get,
  Query,
  NotFoundException,
  Param,
  Res,
  Req,
  StreamableFile,
  ServiceUnavailableException,
  HttpException,
  HttpStatus,
} from '@nestjs/common'
import {
  ApiSecurity,
  ApiTags,
} from '@nestjs/swagger'
import type { Request, Response } from 'express'

import { CurrentUser } from '../../decorators/CurrentUser.decorator'
import { MusicTrackComputed } from './music-track.entity'
import { MusicTrackService } from './music-track.service'

import { GetMusicTrackDto } from './dtos/GetMusicTrack.dto'
import { StreamMusicTrackDto } from './dtos/StreamMusicTrack.dto'
import { StreamMusicTrackQueryDto } from './dtos/StreamMusicTrackQuery.dto'
import { GetMusicTracksDto } from './dtos/GetMusicTracks.dto'

import { nearestMp3Bitrate, TranscodingService } from '../transcoding/transcoding.service'
import { EventService } from '../event/event.service'
import { StandardEndpoint } from '../../decorators/StandardEndpoint.decorator'
import { ApiSecurityTypes } from '../../guards/types'
import { musicFileMimeType } from '../../utils/media'

type ByteRange = { start: number, end: number }

/*
  Resolves the Range header against a body of `size` bytes. A malformed header or a multi-range
  request gets the whole body, which RFC 9110 allows; a range that starts past the end is a 416.
*/
function resolveRange(req: Request, res: Response, size: number): ByteRange | null {
  if (!req.headers.range || !size) {
    return null
  }

  const ranges = req.range(size)

  if (ranges === -1) {
    res.set('Content-Range', `bytes */${size}`)
    throw new HttpException('Range Not Satisfiable', HttpStatus.REQUESTED_RANGE_NOT_SATISFIABLE)
  }

  if (!Array.isArray(ranges) || ranges.type !== 'bytes' || ranges.length !== 1) {
    return null
  }

  return ranges[0]
}

/*
  Ends the stream after `length` bytes and destroys the source, which stops FFmpeg. The transcoded
  length is an estimate, so without this a bounded range would get the rest of the track too.
*/
function limitBytes(source: Readable, length: number): Readable {
  let remaining = length

  const limited = new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      const slice = chunk.subarray(0, remaining)
      remaining -= slice.length
      this.push(slice)

      if (remaining <= 0) {
        source.unpipe(this)
        source.destroy()
        this.end()
      }

      callback()
    },
  })

  limited.on('close', () => source.destroy())

  return source.pipe(limited)
}

@Controller()
@ApiTags('Music')
export class MusicTrackController {
  constructor(
    private readonly musicTrackService: MusicTrackService,
    private readonly transcodingService: TranscodingService,
    private readonly eventService: EventService,
  ) {}

  /**
   * Get a music track.
   */
  @Get('/music/track/:id')
  @StandardEndpoint({
    summary: 'Get a single music track.',
    capabilities: ['MusicTracks.Read'],
  })
  async getMusicTrack(@CurrentUser() user, @Param() { id }: GetMusicTrackDto): Promise<MusicTrackComputed> {
    const musicTrack = await this.musicTrackService.get(id, { artists: true, release: { thumbnails: true } }, user)

    if (!musicTrack) {
      throw new NotFoundException()
    }

    return musicTrack
  }

  /**
   * Get the users tracks.
   */
  @Get('/music/tracks')
  @StandardEndpoint({
    summary: 'Query music tracks.',
    capabilities: ['MusicTracks.Read'],
  })
  async getTracks(@CurrentUser() user, @Query() query: GetMusicTracksDto): Promise<[MusicTrackComputed[], number]> {
    return await this.musicTrackService.query(query, user)
  }

  /**
   * Stream a music track.
   */
  @Get('/music/stream/:id')
  @StandardEndpoint({
    summary: 'Stream a music track.',
    description: 'Stream a music track using either direct stream or transcoding.',
    capabilities: ['MusicTracks.Play'],
  })
  @ApiSecurity(ApiSecurityTypes.LOCAL_USER_JWT_QUERY)
  async streamMusicTrack(
    @Param() { id }: StreamMusicTrackDto,
    @Query() query: StreamMusicTrackQueryDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const musicTrack = await this.musicTrackService.get(id, { file: true })

    if (!musicTrack) {
      throw new NotFoundException()
    }

    // On-the-fly transcoding — skip if the source is already MP3
    if (query.transcode && musicTrack.file.extension !== 'mp3') {
      // CBR MP3 byte-time mapping. Used to estimate total size and to translate
      // Range requests in bytes into FFmpeg seek positions in seconds.
      const bitrate = nearestMp3Bitrate(query.bitrate)
      const bytesPerSecond = bitrate * 1000 / 8
      const totalBytes = musicTrack.duration
        ? Math.ceil(musicTrack.duration * bytesPerSecond)
        : 0

      const range = resolveRange(req, res, totalBytes)
      const start = range?.start ?? 0

      const stream = this.transcodingService.transcodeAudioToMp3(
        musicTrack.file.absolutePath,
        bitrate,
        start / bytesPerSecond,
      )

      res.set({
        'Content-Type': 'audio/mpeg',
        'Accept-Ranges': totalBytes ? 'bytes' : 'none',
      })

      if (!totalBytes) {
        return new StreamableFile(stream)
      }

      const end = range?.end ?? totalBytes - 1
      const length = end - start + 1

      if (range) {
        res.status(206)
        res.set('Content-Range', `bytes ${start}-${end}/${totalBytes}`)
      }

      res.set('Content-Length', String(length))

      return new StreamableFile(limitBytes(stream, length))
    }

    // Direct stream
    const fileStats = fs.statSync(musicTrack.file.absolutePath, { throwIfNoEntry: false })

    if (!fileStats) {
      throw new ServiceUnavailableException('Could not read file stats.')
    }

    const range = resolveRange(req, res, fileStats.size)

    res.set({
      'Content-Type': musicFileMimeType(musicTrack.file),
      'Accept-Ranges': 'bytes',
    })

    if (range) {
      res.status(206)
      res.set({
        'Content-Range': `bytes ${range.start}-${range.end}/${fileStats.size}`,
        'Content-Length': String(range.end - range.start + 1),
      })

      return new StreamableFile(fs.createReadStream(musicTrack.file.absolutePath, range))
    }

    res.set('Content-Length', String(fileStats.size))

    return new StreamableFile(fs.createReadStream(musicTrack.file.absolutePath))
  }
}
