import * as fs from 'fs/promises'
import * as path from 'path'
import { Injectable, NotFoundException } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { In, Repository } from 'typeorm'

import { CinemaVideo } from './cinema-video.entity'
import { CinemaGenre } from './cinema-genre.entity'
import { CinemaArtwork } from './cinema-artwork.entity'
import { CinemaArtworkOwnerType, CinemaVideoRole } from './enums'
import { CinemaSubtitleFile, listSubtitlesForVideo, parseSubtitleFileName } from './cinema-subtitles'
import {
  CinemaCounts,
  CinemaGenreWithCounts,
  CinemaUnsortedVideo,
  CinemaVersion,
  CinemaVideoContext,
  CinemaVideoDetail,
  CinemaVideoFile,
  CinemaVideoPublic,
  MAX_HYDRATED_VIDEO_IDS,
} from './types'

import { Video } from '../video/video.entity'
import { File } from '../indexing/entities/file.entity'
import { Movie } from '../movie/movie.entity'
import { TvShow } from '../tv/tv-show.entity'
import { TvEpisode } from '../tv/tv-episode.entity'
import { ConvertibleSubtitleExtensions } from '../video/subtitles/srt-to-vtt'

import { GetCinemaGenresDto } from './dtos/GetCinemaGenres.dto'
import { GetUnsortedVideosDto } from './dtos/GetUnsortedVideos.dto'

@Injectable()
export class CinemaService {
  constructor(
    @InjectRepository(CinemaVideo)
    private cinemaVideoRepository: Repository<CinemaVideo>,

    @InjectRepository(CinemaGenre)
    private cinemaGenreRepository: Repository<CinemaGenre>,

    @InjectRepository(CinemaArtwork)
    private cinemaArtworkRepository: Repository<CinemaArtwork>,

    @InjectRepository(Video)
    private videoRepository: Repository<Video>,

    @InjectRepository(Movie)
    private movieRepository: Repository<Movie>,

    @InjectRepository(TvShow)
    private tvShowRepository: Repository<TvShow>,

    @InjectRepository(TvEpisode)
    private tvEpisodeRepository: Repository<TvEpisode>,
  ) {}

  /**
   * Returns the artwork rows for one catalogue row, which is what lets the client build
   * the artwork URLs without a second round trip.
   */
  async getArtwork(ownerType: CinemaArtworkOwnerType, ownerId: string): Promise<CinemaArtwork[]> {
    return await this.cinemaArtworkRepository.find({
      where: { ownerType, ownerId },
      order: { kind: 'ASC', size: 'ASC' },
    })
  }

  /**
   * Returns the artwork rows for several owners of one type at once.
   */
  async getArtworkForOwners(ownerType: CinemaArtworkOwnerType, ownerIds: string[]): Promise<Map<string, CinemaArtwork[]>> {
    const byOwner = new Map<string, CinemaArtwork[]>()

    if (!ownerIds.length) {
      return byOwner
    }

    const rows = await this.cinemaArtworkRepository.find({
      where: { ownerType, ownerId: In(ownerIds) },
      order: { kind: 'ASC', size: 'ASC' },
    })

    for (const row of rows) {
      byOwner.set(row.ownerId, (byOwner.get(row.ownerId) || []).concat(row))
    }

    return byOwner
  }

  /**
   * Turns link rows into the detail shape: the video with its embedded tracks and
   * chapters, plus the subtitle files that are next to it on disk right now.
   *
   * Every link must arrive with its video and the video's file already loaded.
   */
  async buildVideoDetails(links: CinemaVideo[]): Promise<CinemaVideoDetail[]> {
    const withVideo = links.filter((link) => !!link.video?.file)

    if (!withVideo.length) {
      return []
    }

    const videos = await this.loadVideoTracks(withVideo.map((link) => link.video.id))
    const folderCache = new Map<string, string[]>()
    const details: CinemaVideoDetail[] = []

    for (const link of withVideo) {
      const video = videos.get(link.video.id) ?? link.video
      const absolutePath = link.video.file.absolutePath

      details.push({
        cinemaVideoId: link.cinemaVideoId,
        videoId: link.video.videoId,
        role: link.role,
        edition: link.edition ?? undefined,
        partNumber: link.partNumber ?? undefined,
        versionLabel: link.versionLabel ?? undefined,
        extraType: link.extraType ?? undefined,
        extraTitle: link.extraTitle ?? undefined,
        sortKey: link.sortKey,
        fileName: path.basename(absolutePath),
        video: this.toPublicVideo(video, link.video.file),
        subtitles: await this.listSubtitles(absolutePath, folderCache),
      })
    }

    return details
  }

  /**
   * Groups feature files into versions so that the parts of one version sit together
   * and a 4K and a 1080p copy stay separate choices.
   */
  groupVersions(details: CinemaVideoDetail[]): CinemaVersion[] {
    const versions = new Map<string, CinemaVersion>()

    for (const detail of [...details].sort((a, b) => (a.sortKey || '').localeCompare(b.sortKey || ''))) {
      const key = `${detail.edition ?? ''}|${detail.versionLabel ?? ''}`
      const version = versions.get(key) ?? {
        key,
        edition: detail.edition,
        versionLabel: detail.versionLabel,
        durationSeconds: 0,
        parts: [],
      }

      version.parts.push(detail)
      version.durationSeconds += detail.video?.durationSeconds ?? 0
      versions.set(key, version)
    }

    return [...versions.values()]
  }

  /**
   * Lists the subtitle files sitting next to a video. One readdir per folder per
   * request, because several parts of one movie share a folder.
   */
  async listSubtitles(absolutePath: string, folderCache?: Map<string, string[]>): Promise<CinemaSubtitleFile[]> {
    const folder = path.dirname(absolutePath)
    let entries = folderCache?.get(folder)

    if (!entries) {
      try {
        entries = await fs.readdir(folder)
      } catch {
        entries = []
      }
      folderCache?.set(folder, entries)
    }

    return listSubtitlesForVideo(path.basename(absolutePath), entries)
  }

  /**
   * Resolves the absolute path of a subtitle the caller asked for, refusing anything
   * that is not a plain sibling of the video with a convertible extension.
   */
  async resolveSubtitlePath(videoId: string, requestedFile: string): Promise<string> {
    const video = await this.getVideoWithFile(videoId)

    // No traversal: the name has to be a bare basename, not a path of any shape
    if (
      !requestedFile
      || requestedFile.includes('/')
      || requestedFile.includes('\\')
      || requestedFile.includes('\0')
      || path.basename(requestedFile) !== requestedFile
      || requestedFile === '.'
      || requestedFile === '..'
    ) {
      throw new NotFoundException('Subtitle not found.')
    }

    const videoFileName = path.basename(video.file.absolutePath)
    const parsed = parseSubtitleFileName(requestedFile, path.parse(videoFileName).name)

    if (!parsed || !(ConvertibleSubtitleExtensions as readonly string[]).includes(parsed.format)) {
      throw new NotFoundException('Subtitle not found.')
    }

    const absolutePath = path.join(path.dirname(video.file.absolutePath), requestedFile)

    try {
      await fs.access(absolutePath)
    } catch {
      throw new NotFoundException('Subtitle not found.')
    }

    return absolutePath
  }

  /**
   * Returns one video with its file, which is what the stream endpoints need.
   */
  async getVideoWithFile(videoId: string, options: { streams?: boolean } = {}): Promise<Video> {
    const video = await this.videoRepository.findOne({
      where: { videoId },
      relations: {
        file: true,
        streams: !!options.streams,
        cinemaVideo: { movie: true, episode: true, season: true, show: true },
      },
    })

    if (!video?.file) {
      throw new NotFoundException('Video not found.')
    }

    return video
  }

  /**
   * Hydrates queue items: videos by their public ids, with the movie or episode they
   * belong to and everything the player needs to start.
   */
  async getVideosByIds(videoIds: string[]): Promise<CinemaVideoContext[]> {
    const ids = [...new Set(videoIds)].slice(0, MAX_HYDRATED_VIDEO_IDS)

    if (!ids.length) {
      return []
    }

    const videos = await this.videoRepository.find({
      where: { videoId: In(ids) },
      relations: {
        file: true,
        streams: true,
        chapters: true,
        cinemaVideo: {
          movie: true,
          episode: { season: { show: true } },
          season: true,
          show: true,
        },
      },
      relationLoadStrategy: 'query',
    })

    const folderCache = new Map<string, string[]>()
    const byId = new Map<string, CinemaVideoContext>()

    for (const video of videos) {
      const link = video.cinemaVideo
      const episode = link?.episode ?? null

      byId.set(video.videoId, {
        cinemaVideoId: link?.cinemaVideoId,
        videoId: video.videoId,
        role: link?.role,
        edition: link?.edition ?? undefined,
        partNumber: link?.partNumber ?? undefined,
        versionLabel: link?.versionLabel ?? undefined,
        extraType: link?.extraType ?? undefined,
        extraTitle: link?.extraTitle ?? undefined,
        sortKey: link?.sortKey,
        fileName: path.basename(video.file.absolutePath),
        video: this.toPublicVideo(this.sortTracks(video), video.file),
        subtitles: await this.listSubtitles(video.file.absolutePath, folderCache),
        movie: link?.movie ?? null,
        episode,
        season: episode?.season ?? link?.season ?? null,
        show: episode?.season?.show ?? link?.show ?? null,
      })
    }

    // The caller's order is the queue's order, so it is the order the response keeps
    return ids.map((id) => byId.get(id)).filter((item): item is CinemaVideoContext => !!item)
  }

  /**
   * Genres with the number of movies and shows in each.
   */
  async getGenres(getCinemaGenresDto: GetCinemaGenresDto): Promise<[CinemaGenreWithCounts[], number]> {
    const { take, skip, order, orderBy } = getCinemaGenresDto

    const [genres, total] = await this.cinemaGenreRepository.findAndCount({
      take,
      skip,
      order: { [orderBy]: order || 'ASC' },
    })

    const genreRowIds = genres.map((genre) => genre.id)
    const [movieCounts, showCounts] = await Promise.all([
      this.countByGenre(this.movieRepository, 'movie', genreRowIds),
      this.countByGenre(this.tvShowRepository, 'show', genreRowIds),
    ])

    const counted = genres.map((genre) => ({
      ...genre,
      movieCount: movieCounts.get(genre.id) || 0,
      showCount: showCounts.get(genre.id) || 0,
    }))

    return [counted, total]
  }

  /**
   * How many rows of one catalogue table carry each of the given genres, in one query
   * rather than one per genre.
   */
  private async countByGenre(
    repository: Repository<Movie> | Repository<TvShow>,
    alias: string,
    genreRowIds: number[],
  ): Promise<Map<number, number>> {
    if (!genreRowIds.length) {
      return new Map()
    }

    // Lower-case aliases because Postgres folds unquoted identifiers
    const rows = await repository.createQueryBuilder(alias)
      .innerJoin(`${alias}.genres`, 'genre')
      .select('genre.id', 'genre_id')
      .addSelect(`COUNT(DISTINCT ${alias}.id)`, 'total')
      .where('genre.id IN (:...genreRowIds)', { genreRowIds })
      .groupBy('genre.id')
      .getRawMany()

    return new Map(rows.map((row) => [Number(row.genre_id), Number(row.total)]))
  }

  /**
   * The headline numbers for the Cinema app's shelves.
   *
   * Each one counts what its list endpoint can actually return, through the same join down
   * to a live file. A plain table count disagrees: a show folder whose files carry no
   * episode marker still gets a TvShow row, and that show has no episode to list.
   */
  async getCounts(): Promise<CinemaCounts> {
    const [movies, shows, episodes, unsorted] = await Promise.all([
      this.movieRepository.createQueryBuilder('movie')
        .leftJoin('movie.videos', 'cv')
        .leftJoin('cv.video', 'video')
        .innerJoin('video.file', 'file')
        .getCount(),

      this.tvShowRepository.createQueryBuilder('show')
        .innerJoin('show.seasons', 'season')
        .innerJoin('season.episodes', 'episode')
        .innerJoin('episode.videos', 'cv', 'cv.role = :featureRole')
        .innerJoin('cv.video', 'video')
        .innerJoin('video.file', 'file')
        .setParameter('featureRole', CinemaVideoRole.FEATURE)
        .getCount(),

      this.tvEpisodeRepository.createQueryBuilder('episode')
        .innerJoin('episode.season', 'season')
        .innerJoin('season.show', 'show')
        .innerJoin('episode.videos', 'cv', 'cv.role = :featureRole')
        .innerJoin('cv.video', 'video')
        .innerJoin('video.file', 'file')
        .setParameter('featureRole', CinemaVideoRole.FEATURE)
        .getCount(),

      this.unsortedQuery().getCount(),
    ])

    return { movies, shows, episodes, unsorted }
  }

  /**
   * The Unsorted shelf: files that were indexed but whose names did not say what they are.
   */
  async getUnsorted(getUnsortedVideosDto: GetUnsortedVideosDto): Promise<[CinemaUnsortedVideo[], number]> {
    const { take, skip, order } = getUnsortedVideosDto

    const [links, total] = await this.unsortedQuery()
      .innerJoinAndSelect('cv.video', 'selectedVideo')
      .innerJoinAndSelect('selectedVideo.file', 'selectedFile')
      .orderBy('cv.createdAt', order || 'DESC')
      .take(take)
      .skip(skip)
      .getManyAndCount()

    const rows = links
      .map((link) => ({
        cinemaVideoId: link.cinemaVideoId,
        videoId: link.video.videoId,
        fileName: path.basename(link.video.file.absolutePath),
        relativePath: link.video.file.relativePath,
        durationSeconds: link.video.durationSeconds,
        createdAt: link.createdAt,
      }))

    return [rows, total]
  }

  /**
   * The unsorted shelf's query, shared by the list and the count so the two cannot drift.
   */
  private unsortedQuery() {
    return this.cinemaVideoRepository.createQueryBuilder('cv')
      .innerJoin('cv.video', 'countedVideo')
      .innerJoin('countedVideo.file', 'countedFile')
      .where('cv.role = :unsortedRole', { unsortedRole: CinemaVideoRole.UNSORTED })
  }

  /**
   * The one place a Video becomes a response body. Everything the Cinema endpoints return
   * goes through here, so the File row is narrowed to the fields a client can act on and
   * the server's own paths stay on the server.
   */
  private toPublicVideo(video: Video, file?: File): CinemaVideoPublic {
    // The later key wins, so the spread's own File row never reaches the response
    return {
      ...video,
      file: file ? this.toPublicFile(file) : undefined,
    }
  }

  private toPublicFile(file: File): CinemaVideoFile {
    return {
      fileId: file.fileId,
      relativePath: file.relativePath,
      extension: file.extension,
      mimeType: file.mimeType,
      size: file.size,
      mtime: file.mtime,
    }
  }

  /**
   * Loads the embedded tracks and chapters of several videos in one go.
   */
  private async loadVideoTracks(videoRowIds: number[]): Promise<Map<number, Video>> {
    const videos = await this.videoRepository.find({
      where: { id: In(videoRowIds) },
      relations: { streams: true, chapters: true },
      relationLoadStrategy: 'query',
    })

    return new Map(videos.map((video) => [video.id, this.sortTracks(video)]))
  }

  // The container's own order is the order players expect to see tracks and chapters in
  private sortTracks(video: Video): Video {
    return {
      ...video,
      streams: [...(video.streams || [])].sort((a, b) => a.streamIndex - b.streamIndex),
      chapters: [...(video.chapters || [])].sort((a, b) => a.chapterIndex - b.chapterIndex),
    } as Video
  }
}
