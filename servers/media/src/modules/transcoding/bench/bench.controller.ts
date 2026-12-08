import * as fs from 'fs'
import * as path from 'path'
import { Controller, Get, Header, NotFoundException, Param } from '@nestjs/common'
import { ApiExcludeController } from '@nestjs/swagger'
import { InjectRepository } from '@nestjs/typeorm'
import * as ip from 'ip'
import { Repository } from 'typeorm'

import { Video } from '../../video/video.entity'
import { StandardEndpoint } from '../../../decorators/StandardEndpoint.decorator'
import { envVar, getCurrentMode, Mode } from '../../../utils/env'
import { HlsSessionService } from '../hls/hls-session.service'
import { isEpisodeVideo } from '../playback/playback.service'

/*
  The transcoding test bench: pick any indexed file and a device profile, ask the playback API,
  and watch the answer play with live numbers. Development builds only, and out of the OpenAPI
  document.
*/
@Controller('transcode/bench')
@ApiExcludeController()
export class TranscodeBenchController {
  constructor(
    private readonly sessions: HlsSessionService,
    @InjectRepository(Video)
    private readonly videoRepository: Repository<Video>,
  ) {}

  @Get('/')
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Header('Cache-Control', 'no-cache')
  @StandardEndpoint({ auth: false, summary: 'Transcoding test bench (development only).' })
  bench(): string {
    this.requireDevelopment()
    return fs.readFileSync(path.join(__dirname, 'bench.html'), 'utf8')
  }

  @Get('/videos')
  @StandardEndpoint({ summary: 'Every indexed video with its tracks, for the bench (development only).', capabilities: ['CinemaApp.Login'] })
  async videos() {
    this.requireDevelopment()

    const videos = await this.videoRepository.find({
      relations: { file: true, streams: true, cinemaVideo: { movie: true, episode: true, season: true, show: true } },
    })

    return {
      // For playing a session on another device on the LAN, such as the TV
      lanOrigin: `http://${ip.address()}:${envVar('CARDINAL_MEDIA_SERVER_PORT', 3080)}`,
      videos: videos
        .filter((video) => video.file)
        .map((video) => ({
          videoId: video.videoId,
          path: video.file.relativePath,
          kind: isEpisodeVideo(video) ? 'episode' : 'movie',
          container: video.container,
          sizeBytes: video.file.size,
          durationSeconds: video.durationSeconds,
          video: { codec: video.videoCodec, codecString: video.videoCodecString, width: video.width, height: video.height, bitDepth: video.bitDepth, hdr: video.hdrFormat },
          audio: (video.streams ?? [])
            .filter((stream) => stream.kind === 'audio')
            .sort((a, b) => a.streamIndex - b.streamIndex)
            .map((stream) => ({ streamIndex: stream.streamIndex, codec: stream.codec, codecString: stream.codecString, channels: stream.channels, language: stream.language, title: stream.title, isDefault: stream.isDefault })),
          subtitles: (video.streams ?? [])
            .filter((stream) => stream.kind === 'subtitle')
            .sort((a, b) => a.streamIndex - b.streamIndex)
            .map((stream) => ({ streamIndex: stream.streamIndex, codec: stream.codec, language: stream.language, title: stream.title })),
        }))
        .sort((a, b) => a.path.localeCompare(b.path)),
    }
  }

  @Get('/status')
  @Header('Cache-Control', 'no-store')
  @StandardEndpoint({ auth: false, summary: 'Session limits and use (development only).' })
  status() {
    this.requireDevelopment()
    return this.sessions.status()
  }

  @Get('/sessions/:sessionId')
  @Header('Cache-Control', 'no-store')
  @StandardEndpoint({ auth: false, summary: 'Live numbers for one session (development only).' })
  stats(@Param('sessionId') sessionId: string) {
    this.requireDevelopment()
    return this.sessions.get(sessionId).stats()
  }

  private requireDevelopment(): void {
    if (getCurrentMode() !== Mode.DEVELOPMENT) {
      throw new NotFoundException()
    }
  }
}
