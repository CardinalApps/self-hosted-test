import { Body, Controller, HttpCode, Param, Post, Req } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import type { Request } from 'express'

import type { User } from '../../user/user.entity'
import { StreamCinemaVideoDto } from '../../cinema/dtos/StreamCinemaVideo.dto'
import { StandardEndpoint } from '../../../decorators/StandardEndpoint.decorator'
import { PlaybackAnswer, PlaybackService } from './playback.service'
import { PlaybackRequestDto } from './PlaybackRequest.dto'

@Controller('cinema/videos')
@ApiTags('Cinema')
export class PlaybackController {
  constructor(private readonly playback: PlaybackService) {}

  /**
   * Ask how to play a video.
   */
  @Post('/:videoId/playback')
  @HttpCode(200)
  @StandardEndpoint({
    summary: 'Ask how to play a video.',
    description: 'From what the client says it decodes and an optional bitrate cap, the server answers direct play, remux, audio-only or full transcode, with a short reason and the path to play (relative to /api/v1). For anything but direct play it starts an HLS session, whose playlists and segments are authorised by the session id in their path; DELETE the session when the viewer leaves. A session idle for two minutes is gone, and a new request from the same playerId ends the previous one. A file the server cannot convert answers method "none" with the reason, never an error. Movies, extras and unsorted files need Movies.Play, episodes TVEpisodes.Play.',
    capabilities: ['CinemaApp.Login'],
    manualCapabilities: ['Movies.Play', 'TVEpisodes.Play'],
    manualCapabilitiesAreAllRequired: false,
  })
  async play(
    @Param() { videoId }: StreamCinemaVideoDto,
    @Body() body: PlaybackRequestDto,
    @Req() req: Request & { user: User },
  ): Promise<PlaybackAnswer> {
    return await this.playback.play(req.user, videoId, body)
  }
}
