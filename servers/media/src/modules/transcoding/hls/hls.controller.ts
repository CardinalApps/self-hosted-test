import * as fs from 'fs'
import * as path from 'path'
import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  NotFoundException,
  Param,
  Post,
  Req,
  Res,
} from '@nestjs/common'
import { ApiExcludeController } from '@nestjs/swagger'
import { InjectRepository } from '@nestjs/typeorm'
import type { Request, Response } from 'express'
import * as ip from 'ip'
import { Repository } from 'typeorm'

import { Video } from '../../video/video.entity'
import { CinemaVideoRole } from '../../cinema/enums'
import { User } from '../../user/user.entity'
import { StandardEndpoint } from '../../../decorators/StandardEndpoint.decorator'
import { envVar, getCurrentMode, Mode } from '../../../utils/env'
import { CreateHlsSessionDto } from './CreateHlsSession.dto'
import { HlsSessionService } from './hls-session.service'
import { HlsTrack } from './playlists'

const PLAYLIST_TYPE = 'application/vnd.apple.mpegurl'
const SEGMENT_FILE = /^(\d+)\.m4s$/

/*
  The transcoding test bench and the prototype HLS endpoints behind it. Development builds only,
  and kept out of the OpenAPI document: this is the proof Brian validates before the real API is
  designed (see the design note), not that API.

  Everything under /sessions/:sessionId is authorised by the session id itself, an unguessable
  capability scoped to one file, so a player can fetch playlists and segments with no headers and
  keep doing so after the access token that created the session has expired.
*/
@Controller('transcode')
@ApiExcludeController()
export class HlsController {
  constructor(
    private readonly sessions: HlsSessionService,
    @InjectRepository(Video)
    private readonly videoRepository: Repository<Video>,
  ) {}

  @Get('/bench')
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Header('Cache-Control', 'no-cache')
  @StandardEndpoint({ auth: false, summary: 'Transcoding test bench (development only).' })
  bench(): string {
    this.requireDevelopment()
    return fs.readFileSync(path.join(__dirname, '..', 'bench', 'bench.html'), 'utf8')
  }

  @Get('/bench/videos')
  @StandardEndpoint({ summary: 'Every indexed video with its tracks, for the bench (development only).', capabilities: ['CinemaApp.Login'] })
  async benchVideos() {
    this.requireDevelopment()

    const videos = await this.videoRepository.find({
      relations: { file: true, streams: true, cinemaVideo: { movie: true, episode: true, season: true, show: true } },
    })

    return videos
      .filter((video) => video.file)
      .map((video) => {
        const link = video.cinemaVideo
        const isEpisode = !!link && (!!link.episode || !!link.season || !!link.show) && link.role !== CinemaVideoRole.UNSORTED

        return {
          videoId: video.videoId,
          path: video.file.relativePath,
          kind: isEpisode ? 'episode' : 'movie',
          container: video.container,
          sizeBytes: video.file.size,
          durationSeconds: video.durationSeconds,
          video: { codec: video.videoCodec, codecString: video.videoCodecString, width: video.width, height: video.height, bitDepth: video.bitDepth, hdr: video.hdrFormat },
          audio: (video.streams ?? [])
            .filter((stream) => stream.kind === 'audio')
            .sort((a, b) => a.streamIndex - b.streamIndex)
            .map((stream) => ({ streamIndex: stream.streamIndex, codec: stream.codec, codecString: stream.codecString, channels: stream.channels, language: stream.language, title: stream.title, isDefault: stream.isDefault })),
          directPath: `/api/v1/cinema/${isEpisode ? 'episode' : 'movie'}/stream/${video.videoId}`,
        }
      })
      .sort((a, b) => a.path.localeCompare(b.path))
  }

  @Post('/sessions')
  @StandardEndpoint({ summary: 'Start a transcode session (development only).', capabilities: ['CinemaApp.Login'] })
  async create(@Body() body: CreateHlsSessionDto, @Req() req: Request & { user: User }) {
    this.requireDevelopment()

    const session = await this.sessions.create(req.user, body)
    const base = `/api/v1/transcode/sessions/${session.sessionId}`

    return {
      sessionId: session.sessionId,
      masterPlaylist: `${base}/master.m3u8`,
      lanMasterPlaylist: `http://${ip.address()}:${envVar('CARDINAL_MEDIA_SERVER_PORT', 3080)}${base}/master.m3u8`,
      stats: `${base}/stats`,
      startSeconds: body.startSeconds ?? 0,
    }
  }

  @Get('/sessions/:sessionId/stats')
  @Header('Cache-Control', 'no-store')
  @StandardEndpoint({ auth: false, summary: 'Live numbers for one session (development only).' })
  stats(@Param('sessionId') sessionId: string) {
    this.requireDevelopment()
    return this.sessions.get(sessionId).stats()
  }

  @Delete('/sessions/:sessionId')
  @StandardEndpoint({ auth: false, summary: 'Stop a transcode session (development only).' })
  stop(@Param('sessionId') sessionId: string): void {
    this.requireDevelopment()
    this.sessions.stop(sessionId)
  }

  @Get('/sessions/:sessionId/master.m3u8')
  @Header('Content-Type', PLAYLIST_TYPE)
  @Header('Cache-Control', 'no-cache')
  @StandardEndpoint({ auth: false, summary: 'HLS master playlist (development only).' })
  master(@Param('sessionId') sessionId: string): string {
    this.requireDevelopment()
    const session = this.sessions.get(sessionId)
    session.touch()
    return session.masterPlaylist()
  }

  @Get('/sessions/:sessionId/video.m3u8')
  @Header('Content-Type', PLAYLIST_TYPE)
  @Header('Cache-Control', 'no-cache')
  @StandardEndpoint({ auth: false, summary: 'HLS video playlist (development only).' })
  videoPlaylist(@Param('sessionId') sessionId: string): string {
    return this.mediaPlaylist(sessionId, 'video')
  }

  @Get('/sessions/:sessionId/audio.m3u8')
  @Header('Content-Type', PLAYLIST_TYPE)
  @Header('Cache-Control', 'no-cache')
  @StandardEndpoint({ auth: false, summary: 'HLS audio playlist (development only).' })
  audioPlaylist(@Param('sessionId') sessionId: string): string {
    return this.mediaPlaylist(sessionId, 'audio')
  }

  @Get('/sessions/:sessionId/:track/:file')
  @StandardEndpoint({ auth: false, summary: 'HLS initialization section or media segment (development only).' })
  async media(
    @Param('sessionId') sessionId: string,
    @Param('track') track: string,
    @Param('file') file: string,
    @Res() res: Response,
  ): Promise<void> {
    this.requireDevelopment()

    if (track !== 'video' && track !== 'audio') {
      throw new NotFoundException()
    }

    const session = this.sessions.get(sessionId)
    const contentType = track === 'video' ? 'video/mp4' : 'audio/mp4'

    try {
      if (file === 'init.mp4') {
        const init = await session.getInit(track as HlsTrack)
        res.set({ 'Content-Type': contentType, 'Cache-Control': 'private, max-age=3600' }).send(init)
        return
      }

      const match = SEGMENT_FILE.exec(file)

      if (!match) {
        throw new NotFoundException()
      }

      const segmentPath = await session.getSegment(track as HlsTrack, Number(match[1]))

      res.set({ 'Content-Type': contentType, 'Cache-Control': 'private, max-age=600' })
      res.sendFile(segmentPath, (error) => {
        if (error && !res.headersSent) {
          res.status(404).end()
        }
      })
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error
      }

      if (!res.headersSent) {
        res.status(error instanceof RangeError ? 404 : 503).json({ message: (error as Error).message })
      }
    }
  }

  private mediaPlaylist(sessionId: string, track: HlsTrack): string {
    this.requireDevelopment()
    const session = this.sessions.get(sessionId)
    session.touch()
    return session.mediaPlaylist(track)
  }

  private requireDevelopment(): void {
    if (getCurrentMode() !== Mode.DEVELOPMENT) {
      throw new NotFoundException()
    }
  }
}
