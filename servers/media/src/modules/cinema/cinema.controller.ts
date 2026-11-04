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
import { ApiSecurity, ApiTags } from '@nestjs/swagger'
import type { Request, Response } from 'express'

import { CinemaService } from './cinema.service'
import { CinemaVideoRole } from './enums'
import {
  CinemaCounts,
  CinemaGenreWithCounts,
  CinemaUnsortedVideo,
  CinemaVideoContext,
} from './types'

import { GetCinemaGenresDto } from './dtos/GetCinemaGenres.dto'
import { GetUnsortedVideosDto } from './dtos/GetUnsortedVideos.dto'
import { GetCinemaVideosDto } from './dtos/GetCinemaVideos.dto'
import { GetCinemaSubtitleParamsDto, GetCinemaSubtitleQueryDto, GetEmbeddedSubtitleParamsDto } from './dtos/GetCinemaSubtitle.dto'
import { StreamCinemaVideoDto } from './dtos/StreamCinemaVideo.dto'

import { Video } from '../video/video.entity'
import { VideoStreamService } from '../video/video-stream.service'
import { subtitleFileToVtt, VTT_MIME } from '../video/subtitles/srt-to-vtt'
import { EmbeddedSubtitleService } from '../video/subtitles/embedded-subtitles.service'

import { StandardEndpoint } from '../../decorators/StandardEndpoint.decorator'
import { ApiSecurityTypes } from '../../guards/types'

@Controller('cinema')
@ApiTags('Cinema')
export class CinemaController {
  constructor(
    private readonly cinemaService: CinemaService,
    private readonly videoStreamService: VideoStreamService,
    private readonly embeddedSubtitles: EmbeddedSubtitleService,
  ) {}

  /**
   * Get the cinema genres.
   */
  @Get('/genres')
  @StandardEndpoint({
    summary: 'Query cinema genres.',
    description: 'Genres shared by movies and shows, each with the number of movies and shows that carry it.',
    capabilities: ['CinemaGenres.Read'],
  })
  async getGenres(@Query() query: GetCinemaGenresDto): Promise<[CinemaGenreWithCounts[], number]> {
    return await this.cinemaService.getGenres(query)
  }

  /**
   * Get the size of the cinema library.
   */
  @Get('/counts')
  @StandardEndpoint({
    summary: 'Get the size of the cinema library.',
    description: 'The number of movies, shows, episodes and unsorted video files in the library.',
    capabilities: ['Movies.Read'],
  })
  async getCounts(): Promise<CinemaCounts> {
    return await this.cinemaService.getCounts()
  }

  /**
   * Get the video files whose names did not say what they are.
   */
  @Get('/unsorted')
  @StandardEndpoint({
    summary: 'Query unsorted video files.',
    description: 'Video files that were indexed but could not be matched to a movie or an episode. They still play, through the movie stream endpoint.',
    capabilities: ['Movies.Read'],
  })
  async getUnsorted(@Query() query: GetUnsortedVideosDto): Promise<[CinemaUnsortedVideo[], number]> {
    return await this.cinemaService.getUnsorted(query)
  }

  /**
   * Hydrate queue items.
   */
  @Get('/videos')
  @StandardEndpoint({
    summary: 'Get videos by their ids.',
    description: 'Hydrates playback queue items: each video with its embedded tracks, chapters, sidecar subtitles and the movie or episode it belongs to. The response keeps the order of the requested ids.',
    capabilities: ['CinemaApp.Login'],
  })
  async getVideos(@Query() { ids }: GetCinemaVideosDto): Promise<CinemaVideoContext[]> {
    return await this.cinemaService.getVideosByIds(ids)
  }

  /**
   * Serve a sidecar subtitle file as WebVTT.
   */
  @Get('/subtitles/:videoId')
  @Header('Cache-Control', 'private, no-cache')
  @StandardEndpoint({
    summary: 'Get a subtitle file as WebVTT.',
    description: 'Serves a subtitle file that sits next to the video. The name must be a plain sibling of the video file with a convertible extension (srt, vtt, ass, ssa); anything else is a 404.',
    capabilities: ['CinemaApp.Login'],
  })
  async getSubtitle(
    @Param() { videoId }: GetCinemaSubtitleParamsDto,
    @Query() { file }: GetCinemaSubtitleQueryDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<string> {
    const absolutePath = await this.cinemaService.resolveSubtitlePath(videoId, file)

    res.set('Content-Type', VTT_MIME)

    return await subtitleFileToVtt(absolutePath)
  }

  /**
   * Serve an embedded text subtitle track as WebVTT.
   */
  @Get('/subtitles/:videoId/streams/:streamIndex')
  @Header('Cache-Control', 'private, max-age=3600')
  @StandardEndpoint({
    summary: 'Get an embedded subtitle track as WebVTT.',
    description: 'A SubRip, ASS, SSA, WebVTT or MP4 timed text track inside the video file, by its streamIndex, converted to WebVTT for players that cannot read it out of the container, transcoded HLS streams included. The first request for a file reads all of its text tracks, which takes as long as reading the file; the playback endpoint starts that early. Image subtitles (PGS, VobSub) are a 404. Needs FFmpeg on the server (503 without).',
    capabilities: ['CinemaApp.Login'],
  })
  @ApiSecurity(ApiSecurityTypes.LOCAL_USER_JWT_QUERY)
  async getEmbeddedSubtitle(
    @Param() { videoId, streamIndex }: GetEmbeddedSubtitleParamsDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<string> {
    const video = await this.cinemaService.getVideoWithFile(videoId, { streams: true })
    const vtt = await this.embeddedSubtitles.vtt(video, streamIndex)

    res.set('Content-Type', VTT_MIME)

    return vtt
  }

  /**
   * Stream a movie, an extra or an unsorted file.
   */
  @Get('/movie/stream/:videoId')
  @StandardEndpoint({
    summary: 'Stream a movie.',
    description: 'Direct play with Range support. Unsorted video files stream here too.',
    capabilities: ['Movies.Play'],
  })
  @ApiSecurity(ApiSecurityTypes.LOCAL_USER_JWT_QUERY)
  async streamMovie(
    @Param() { videoId }: StreamCinemaVideoDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile | undefined> {
    return await this.stream(videoId, 'movie', req, res)
  }

  /**
   * Stream an episode.
   */
  @Get('/episode/stream/:videoId')
  @StandardEndpoint({
    summary: 'Stream a TV episode.',
    description: 'Direct play with Range support.',
    capabilities: ['TVEpisodes.Play'],
  })
  @ApiSecurity(ApiSecurityTypes.LOCAL_USER_JWT_QUERY)
  async streamEpisode(
    @Param() { videoId }: StreamCinemaVideoDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile | undefined> {
    return await this.stream(videoId, 'episode', req, res)
  }

  /**
   * The shared body of both stream endpoints. They only exist separately because the
   * capabilities guard requires every capability it is given, so playing a movie and
   * playing an episode cannot be gated by one route.
   */
  private async stream(
    videoId: string,
    kind: 'movie' | 'episode',
    req: Request,
    res: Response,
  ): Promise<StreamableFile | undefined> {
    const video = await this.cinemaService.getVideoWithFile(videoId)

    if (!this.belongsTo(video, kind)) {
      throw new NotFoundException('Video not found.')
    }

    const body = await this.videoStreamService.stream(
      { absolutePath: video.file.absolutePath, size: video.file.size },
      req.headers.range,
      res,
    )

    // A 416 carries no body
    return body ?? undefined
  }

  // Which of the two stream endpoints may serve this file
  private belongsTo(video: Video, kind: 'movie' | 'episode'): boolean {
    const link = video.cinemaVideo

    if (kind === 'episode') {
      return !!link && (!!link.episode || !!link.season || !!link.show)
    }

    if (!link) {
      return true
    }

    return link.role === CinemaVideoRole.UNSORTED || (!link.episode && !link.season && !link.show)
  }
}
