import { Controller, Delete, Get, HttpCode, NotFoundException, Param, Res } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import type { Response } from 'express'

import { StandardEndpoint } from '../../../decorators/StandardEndpoint.decorator'
import { HlsSessionService } from './hls-session.service'
import { HlsTrack, isHlsTrack } from './playlists'

const PLAYLIST_TYPE = 'application/vnd.apple.mpegurl'
const SEGMENT_FILE = /^(\d+)\.m4s$/
const MEDIA_PLAYLIST = /^([\w-]+)\.m3u8$/

/*
  The HLS presentation of a transcode session, started by POST /cinema/videos/:videoId/playback.
  Everything here is authorised by the session id in the path, an unguessable capability scoped to
  one file for one user, so a player fetches playlists and segments with no headers, and keeps
  doing so after the access token that started the session has expired.
*/
@Controller('transcode/sessions')
@ApiTags('Cinema')
export class HlsController {
  constructor(private readonly sessions: HlsSessionService) {}

  @Delete('/:sessionId')
  @HttpCode(204)
  @StandardEndpoint({ auth: false, summary: 'Stop a transcode session.', description: 'For when the viewer leaves. The session id is the credential.' })
  stop(@Param('sessionId') sessionId: string): void {
    this.sessions.stop(sessionId)
  }

  @Get('/:sessionId/:playlist')
  @StandardEndpoint({ auth: false, summary: 'An HLS playlist of a transcode session.', description: 'master.m3u8, then the media playlists it names. Every URI inside is relative.' })
  playlist(@Param('sessionId') sessionId: string, @Param('playlist') playlist: string, @Res() res: Response): void {
    const session = this.sessions.get(sessionId)
    const track = MEDIA_PLAYLIST.exec(playlist)?.[1]

    session.touch()
    res.set({ 'Content-Type': PLAYLIST_TYPE, 'Cache-Control': 'no-cache' })

    if (playlist === 'master.m3u8') {
      res.send(session.masterPlaylist())
      return
    }

    if (!track || !isHlsTrack(track) || !session.hasTrack(track)) {
      throw new NotFoundException()
    }

    res.send(session.mediaPlaylist(track))
  }

  @Get('/:sessionId/:track/:file')
  @StandardEndpoint({ auth: false, summary: 'An HLS initialization section or media segment of a transcode session.' })
  async media(
    @Param('sessionId') sessionId: string,
    @Param('track') track: string,
    @Param('file') file: string,
    @Res() res: Response,
  ): Promise<void> {
    const session = this.sessions.get(sessionId)

    if (!isHlsTrack(track) || !session.hasTrack(track)) {
      throw new NotFoundException()
    }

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
}
