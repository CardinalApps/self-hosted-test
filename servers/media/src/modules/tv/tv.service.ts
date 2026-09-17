import { Injectable, NotFoundException } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { In, Repository } from 'typeorm'

import { TvShow } from './tv-show.entity'
import { TvSeason } from './tv-season.entity'
import { TvEpisode } from './tv-episode.entity'

import { GetTvShowsDto } from './dtos/GetTvShows.dto'
import { GetTvShowEpisodesDto } from './dtos/GetTvShowEpisodes.dto'
import { GetTvEpisodesDto } from './dtos/GetTvEpisodes.dto'

import { CinemaVideo } from '../cinema/cinema-video.entity'
import { CinemaService } from '../cinema/cinema.service'
import { CinemaArtwork } from '../cinema/cinema-artwork.entity'
import { CinemaArtworkOwnerType, CinemaVideoRole } from '../cinema/enums'
import { TvEpisodeDetail, TvEpisodeListItem, TvShowDetail, TvSeasonSummary } from '../cinema/types'
import { CinemaHistory } from '../cinema-history/cinema-history.entity'
import { buildResumeState } from '../cinema-history/resume'
import { SPECIALS_SEASON_NUMBER } from '../cinema-history/next-up'

import { LibraryService } from '../library/library.service'
import { Rating, RatingMediaType } from '../rating/rating.entity'
import { FAVORITE_THRESHOLD } from '../rating/rating.service'
import { User } from '../user/user.entity'

export type TvShowListItem = TvShow & {
  watchedEpisodeCount: number
  rating: number | null
  // Only present when the caller asked for it
  artwork?: CinemaArtwork[]
}

@Injectable()
export class TvService {
  constructor(
    @InjectRepository(TvShow)
    private tvShowRepository: Repository<TvShow>,

    @InjectRepository(TvSeason)
    private tvSeasonRepository: Repository<TvSeason>,

    @InjectRepository(TvEpisode)
    private tvEpisodeRepository: Repository<TvEpisode>,

    @InjectRepository(CinemaVideo)
    private cinemaVideoRepository: Repository<CinemaVideo>,

    @InjectRepository(CinemaHistory)
    private cinemaHistoryRepository: Repository<CinemaHistory>,

    @InjectRepository(Rating)
    private ratingRepository: Repository<Rating>,

    private readonly libraryService: LibraryService,
    private readonly cinemaService: CinemaService,
  ) {}

  /**
   * Returns shows.
   */
  async query(getTvShowsDto: GetTvShowsDto, user?: User): Promise<[TvShowListItem[], number]> {
    const { take, skip, order, orderBy, genres, artwork, genre, q, favorites, libraries } = getTvShowsDto

    if (favorites && !user) {
      return [[], 0]
    }

    const qb = this.tvShowRepository.createQueryBuilder('tvShow')

    if (genres) qb.leftJoinAndSelect('tvShow.genres', 'genres')

    /*
      A show is five hops from the file it is ultimately made of, so it is filtered through a
      subquery on show ids rather than a join chain, which would multiply the rows. The chain
      is inner-joined all the way down, so a show whose files are all soft-deleted drops out.
    */
    const [liveFilesCondition, liveFilesParameters] = await this.showsWithLiveFiles(libraries)
    qb.andWhere(liveFilesCondition).setParameters(liveFilesParameters)

    if (genre) {
      qb.innerJoin('tvShow.genres', 'filterGenre', 'filterGenre.cinemaGenreId = :genreId', { genreId: genre })
    }

    if (q) {
      qb.andWhere(
        '(LOWER(tvShow.title) LIKE :showSearch OR LOWER(tvShow.sortTitle) LIKE :showSearch)',
        { showSearch: `%${q.toLowerCase()}%` },
      )
    }

    if (favorites) {
      qb.innerJoin(
        Rating,
        'favorite',
        'favorite.media_type = :favoriteMediaType AND favorite.media_id = tvShow.tv_show_id AND favorite.user_id = :favoriteUserId AND favorite.rating = :favoriteThreshold',
        {
          favoriteMediaType: RatingMediaType.TV_SHOW,
          favoriteUserId: user.id,
          favoriteThreshold: FAVORITE_THRESHOLD,
        },
      )
    }

    qb.orderBy(orderBy === 'title' ? 'tvShow.sortTitle' : `tvShow.${orderBy}`, order || 'ASC')
      .take(take)
      .skip(skip)

    const [shows, total] = await qb.getManyAndCount()
    const decorated = await this.decorateShows(shows, user)

    if (artwork) {
      const byOwner = await this.cinemaService.getArtworkForOwners(
        CinemaArtworkOwnerType.SHOW,
        decorated.map((show) => show.tvShowId),
      )
      for (const show of decorated) {
        show.artwork = byOwner.get(show.tvShowId) || []
      }
    }

    return [decorated, total]
  }

  /**
   * One show with its seasons, each carrying how many episodes it holds and how many of
   * them this user has finished.
   */
  async getShow(tvShowId: string, user?: User): Promise<TvShowDetail> {
    const show = await this.tvShowRepository.findOne({
      where: { tvShowId },
      relations: { genres: true },
    })

    if (!show) {
      throw new NotFoundException('Show not found.')
    }

    const seasons = await this.tvSeasonRepository.find({
      where: { show: { id: show.id } },
    })

    const extras = await this.cinemaVideoRepository.find({
      where: [
        { show: { id: show.id }, role: CinemaVideoRole.EXTRA },
        { season: { show: { id: show.id } }, role: CinemaVideoRole.EXTRA },
      ],
      relations: { video: { file: true } },
      order: { sortKey: 'ASC' },
    })

    const [artwork, extraDetails, decorated] = await Promise.all([
      this.cinemaService.getArtwork(CinemaArtworkOwnerType.SHOW, show.tvShowId),
      this.cinemaService.buildVideoDetails(extras),
      this.decorateShows([show], user),
    ])

    return {
      ...decorated[0],
      genres: show.genres || [],
      artwork,
      seasons: await this.summarizeSeasons(seasons, user),
      extras: extraDetails,
    }
  }

  /**
   * The episodes of a show, optionally of one season, each with this user's progress.
   */
  async getShowEpisodes(
    tvShowId: string,
    getTvShowEpisodesDto: GetTvShowEpisodesDto,
    user?: User,
  ): Promise<[TvEpisodeListItem[], number]> {
    const { take, skip, order, orderBy, season } = getTvShowEpisodesDto

    const show = await this.tvShowRepository.findOne({ where: { tvShowId } })

    if (!show) {
      throw new NotFoundException('Show not found.')
    }

    const qb = this.tvEpisodeRepository.createQueryBuilder('episode')
      .innerJoinAndSelect('episode.season', 'season')
      .innerJoin('episode.videos', 'cv', 'cv.role = :featureRole', { featureRole: CinemaVideoRole.FEATURE })
      .innerJoin('cv.video', 'video')
      .innerJoin('video.file', 'file')
      .where('season.show = :showRowId', { showRowId: show.id })

    if (season !== undefined) {
      qb.andWhere('season.number = :seasonNumber', { seasonNumber: season })
    }

    qb.orderBy('season.number', 'ASC')
      .addOrderBy(`episode.${orderBy}`, order || 'ASC')
      .take(take)
      .skip(skip)

    const [episodes, total] = await qb.getManyAndCount()

    return [await this.decorateEpisodes(episodes, user), total]
  }

  /**
   * Episodes across every show, which is what the recently-added shelf is built from.
   */
  async queryEpisodes(getTvEpisodesDto: GetTvEpisodesDto, user?: User): Promise<[TvEpisodeListItem[], number]> {
    const { take, skip, order, orderBy, show, libraries } = getTvEpisodesDto

    const qb = this.tvEpisodeRepository.createQueryBuilder('episode')
      .innerJoinAndSelect('episode.season', 'season')
      .innerJoinAndSelect('season.show', 'show')
      .innerJoin('episode.videos', 'cv', 'cv.role = :featureRole', { featureRole: CinemaVideoRole.FEATURE })
      .innerJoin('cv.video', 'video')

    if (libraries?.length) {
      const libraryEntities = await this.libraryService.getLibraries(libraries)
      qb.innerJoin('video.file', ...this.libraryService.createJoinArgs(libraryEntities))
    } else {
      qb.innerJoin('video.file', 'file')
    }

    if (show) {
      qb.andWhere('show.tvShowId = :showId', { showId: show })
    }

    qb.orderBy(`episode.${orderBy}`, order || 'DESC')
      .take(take)
      .skip(skip)

    const [episodes, total] = await qb.getManyAndCount()

    return [await this.decorateEpisodes(episodes, user), total]
  }

  /**
   * One episode with its versions, its show and season, and where this user left off.
   */
  async getEpisode(tvEpisodeId: string, user?: User): Promise<TvEpisodeDetail> {
    const episode = await this.tvEpisodeRepository.findOne({
      where: { tvEpisodeId },
      relations: { season: { show: true } },
    })

    if (!episode) {
      throw new NotFoundException('Episode not found.')
    }

    const links = await this.cinemaVideoRepository.find({
      where: { episode: { id: episode.id }, role: CinemaVideoRole.FEATURE },
      relations: { video: { file: true } },
      order: { sortKey: 'ASC' },
    })

    const [details, artwork] = await Promise.all([
      this.cinemaService.buildVideoDetails(links),
      this.cinemaService.getArtwork(CinemaArtworkOwnerType.EPISODE, episode.tvEpisodeId),
    ])

    const [decorated] = await this.decorateEpisodes([episode], user)

    return {
      ...decorated,
      season: episode.season,
      show: episode.season?.show,
      artwork,
      versions: this.cinemaService.groupVersions(details),
      resume: await this.getResume(episode.id, user),
    }
  }

  /**
   * The `tvShow.id IN (...)` clause that keeps shows with no live files out, and applies
   * the library filter when one was asked for.
   */
  private async showsWithLiveFiles(libraries?: string[]): Promise<[string, Record<string, unknown>]> {
    const sub = this.tvShowRepository.createQueryBuilder('libraryShow')
      .select('libraryShow.id')
      .innerJoin('libraryShow.seasons', 'librarySeason')
      .innerJoin('librarySeason.episodes', 'libraryEpisode')
      .innerJoin('libraryEpisode.videos', 'libraryCinemaVideo', 'libraryCinemaVideo.role = :featureRole', {
        featureRole: CinemaVideoRole.FEATURE,
      })
      .innerJoin('libraryCinemaVideo.video', 'libraryVideo')

    if (libraries?.length) {
      const libraryEntities = await this.libraryService.getLibraries(libraries)
      sub.innerJoin('libraryVideo.file', ...this.libraryService.createJoinArgs(libraryEntities))
    } else {
      sub.innerJoin('libraryVideo.file', 'file')
    }

    return [`tvShow.id IN (${sub.getQuery()})`, sub.getParameters()]
  }

  /**
   * Seasons ordered the way the app lists them: by number, with the specials last.
   */
  private async summarizeSeasons(seasons: TvSeason[], user?: User): Promise<TvSeasonSummary[]> {
    const watchedBySeason = new Map<number, number>()

    if (user && seasons.length) {
      const watched = await this.cinemaHistoryRepository.find({
        where: {
          user: { id: user.id },
          completed: true,
          episode: { season: { id: In(seasons.map((season) => season.id)) } },
        },
        relations: { episode: { season: true } },
      })

      // One row per viewing, so the same episode watched twice must only count once
      const countedEpisodes = new Set<number>()

      for (const row of watched) {
        const seasonRowId = row.episode?.season?.id

        if (!seasonRowId || countedEpisodes.has(row.episode.id)) {
          continue
        }

        countedEpisodes.add(row.episode.id)
        watchedBySeason.set(seasonRowId, (watchedBySeason.get(seasonRowId) || 0) + 1)
      }
    }

    return seasons
      .map((season) => ({
        tvSeasonId: season.tvSeasonId,
        number: season.number,
        title: season.title,
        episodeCount: season.episodeCount,
        watchedCount: watchedBySeason.get(season.id) || 0,
      }))
      .sort((a, b) => {
        if (a.number === SPECIALS_SEASON_NUMBER) return 1
        if (b.number === SPECIALS_SEASON_NUMBER) return -1
        return a.number - b.number
      })
  }

  /**
   * The user's newest unfinished viewing of this episode.
   */
  private async getResume(episodeRowId: number, user?: User) {
    if (!user) {
      return null
    }

    const entry = await this.cinemaHistoryRepository.findOne({
      where: {
        user: { id: user.id },
        episode: { id: episodeRowId },
        completed: false,
      },
      relations: { video: true },
      // The row id breaks a same-millisecond tie, so the newest viewing is deterministic
      order: { updatedAt: 'DESC', id: 'DESC' },
    })

    return buildResumeState(entry)
  }

  /**
   * Attaches the per-user facts a show grid renders.
   */
  private async decorateShows(shows: TvShow[], user?: User): Promise<TvShowListItem[]> {
    if (!user || !shows.length) {
      return shows.map((show) => ({ ...show, watchedEpisodeCount: 0, rating: null }))
    }

    const [watched, ratings] = await Promise.all([
      this.cinemaHistoryRepository.find({
        where: {
          user: { id: user.id },
          completed: true,
          episode: { season: { show: { id: In(shows.map((show) => show.id)) } } },
        },
        relations: { episode: { season: { show: true } } },
      }),
      this.ratingRepository.find({
        where: {
          user: { id: user.id },
          mediaType: RatingMediaType.TV_SHOW,
          mediaId: In(shows.map((show) => show.tvShowId)),
        },
      }),
    ])

    const countedEpisodes = new Set<number>()
    const watchedByShow = new Map<number, number>()

    for (const row of watched) {
      const showRowId = row.episode?.season?.show?.id

      if (!showRowId || countedEpisodes.has(row.episode.id)) {
        continue
      }

      countedEpisodes.add(row.episode.id)
      watchedByShow.set(showRowId, (watchedByShow.get(showRowId) || 0) + 1)
    }

    const ratingByShow = new Map(ratings.map((row) => [row.mediaId, row.rating]))

    return shows.map((show) => ({
      ...show,
      watchedEpisodeCount: watchedByShow.get(show.id) || 0,
      rating: ratingByShow.get(show.tvShowId) ?? null,
    }))
  }

  /**
   * Attaches each episode's playable videos and this user's progress through it.
   */
  private async decorateEpisodes(episodes: TvEpisode[], user?: User): Promise<TvEpisodeListItem[]> {
    if (!episodes.length) {
      return []
    }

    const rowIds = episodes.map((episode) => episode.id)

    const links = await this.cinemaVideoRepository.find({
      where: { episode: { id: In(rowIds) }, role: CinemaVideoRole.FEATURE },
      relations: { episode: true, video: { file: true } },
      order: { sortKey: 'ASC' },
    })

    const videosByEpisode = new Map<number, TvEpisodeListItem['videos']>()

    for (const link of links) {
      if (!link.episode || !link.video?.file) {
        continue
      }

      videosByEpisode.set(link.episode.id, (videosByEpisode.get(link.episode.id) || []).concat({
        videoId: link.video.videoId,
        durationSeconds: link.video.durationSeconds,
        sortKey: link.sortKey,
      }))
    }

    const progressByEpisode = new Map<number, TvEpisodeListItem['progress']>()

    if (user) {
      const rows = await this.cinemaHistoryRepository.find({
        where: { user: { id: user.id }, episode: { id: In(rowIds) } },
        relations: { episode: true },
        order: { updatedAt: 'DESC', id: 'DESC' },
      })

      for (const row of rows) {
        const episodeRowId = row.episode?.id

        if (!episodeRowId) {
          continue
        }

        const existing = progressByEpisode.get(episodeRowId)

        // Newest first, so the first row sets the position; any later one can only mark it watched
        if (!existing) {
          progressByEpisode.set(episodeRowId, {
            positionSeconds: row.positionSeconds,
            progress: row.progress,
            completed: row.completed,
          })
        } else if (row.completed) {
          existing.completed = true
        }
      }
    }

    return episodes.map((episode) => ({
      ...episode,
      seasonNumber: episode.season?.number,
      videos: videosByEpisode.get(episode.id) || [],
      progress: progressByEpisode.get(episode.id) || null,
    }))
  }
}
