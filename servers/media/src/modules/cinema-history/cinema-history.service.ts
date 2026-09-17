import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { In, IsNull, Not, Repository } from 'typeorm'

import { CinemaHistory } from './cinema-history.entity'
import { NextUpCandidate, pickNextUpEpisode } from './next-up'

import { UpsertCinemaHistoryEntryDto } from './dtos/UpsertCinemaHistoryEntry.dto'
import { GetCinemaHistoryEntriesDto } from './dtos/GetCinemaHistoryEntries.dto'
import { DeleteCinemaHistoryEntriesDto } from './dtos/DeleteCinemaHistoryEntries.dto'
import { GetContinueWatchingDto } from './dtos/GetContinueWatching.dto'
import { GetNextUpDto } from './dtos/GetNextUp.dto'

import { Video } from '../video/video.entity'
import { TvEpisode } from '../tv/tv-episode.entity'
import { TvShow } from '../tv/tv-show.entity'
import { CinemaVideo } from '../cinema/cinema-video.entity'
import { CinemaVideoRole } from '../cinema/enums'
import { EventService } from '../event/event.service'
import { PlaybackQueueItem } from '../playback-queue/playback-queue-item.entity'
import { PlaybackQueueEvents } from '../playback-queue/events'
import { User } from '../user/user.entity'

/* The same threshold the music library already uses: a viewing that got this far was wanted,
   and anything less can be a bail-out. Sticky once reached. */
export const WATCHED_THRESHOLD = 0.9

// Past this the last few seconds are credits, so it counts as having been played through
export const COMPLETE_SNAP_THRESHOLD = 0.991

// A minute keeps Continue Watching honest: opening something and deciding against it does not stick
export const CONTINUE_WATCHING_MIN_SECONDS = 60

export type NextUpEntry = {
  show: TvShow
  episode: TvEpisode
  seasonNumber: number
  videoId: string | null
  lastCompletedAt: Date
}

@Injectable()
export class CinemaHistoryService {
  constructor(
    @InjectRepository(CinemaHistory)
    private cinemaHistoryRepository: Repository<CinemaHistory>,

    @InjectRepository(PlaybackQueueItem)
    private playbackQueueItemRepository: Repository<PlaybackQueueItem>,

    @InjectRepository(Video)
    private videoRepository: Repository<Video>,

    @InjectRepository(TvEpisode)
    private tvEpisodeRepository: Repository<TvEpisode>,

    @InjectRepository(CinemaVideo)
    private cinemaVideoRepository: Repository<CinemaVideo>,

    private readonly eventService: EventService,
  ) {}

  /**
   * Records where the user is in a video. The queue item is the upsert key, so reporting
   * progress twice for one viewing updates one row, and playing the same thing from a new
   * queue tomorrow is a second viewing.
   */
  async upsertPlaybackEntry(user: User, dto: UpsertCinemaHistoryEntryDto): Promise<CinemaHistory> {
    const queueItem = await this.playbackQueueItemRepository.findOne({
      where: { queueItemId: dto.queueItemId },
      relations: { queue: { user: true } },
    })

    if (!queueItem) {
      throw new NotFoundException('Queue item not found.')
    }

    if (queueItem.queue?.user?.id !== user.id) {
      throw new ForbiddenException()
    }

    if (queueItem.mediaType !== 'video' || queueItem.mediaId !== dto.videoId) {
      throw new BadRequestException('The queue item does not reference that video.')
    }

    const video = await this.videoRepository.findOne({
      where: { videoId: dto.videoId },
      relations: { cinemaVideo: { movie: true, episode: true } },
    })

    if (!video) {
      throw new NotFoundException('Video not found.')
    }

    const existing = await this.cinemaHistoryRepository.findOne({
      where: { queueItem: { queueItemId: dto.queueItemId } },
    })

    const raw = video.durationSeconds ? dto.seconds / video.durationSeconds : 0
    const progress = raw > COMPLETE_SNAP_THRESHOLD ? 1 : raw

    const saved = await this.cinemaHistoryRepository.save({
      ...(existing ? { id: existing.id } : {}),
      queueItem,
      user,
      video,
      /*
        Denormalized from the link so the viewing survives a de-index: re-indexing the file
        makes a new Video row, and Continue Watching has to keep pointing at the movie.
      */
      movie: video.cinemaVideo?.movie ?? null,
      episode: video.cinemaVideo?.episode ?? null,
      positionSeconds: dto.seconds,
      progress,
      completed: !!existing?.completed || progress >= WATCHED_THRESHOLD,
    })

    // Playing a queue item is what tells dynamic queues to generate more items in time
    this.eventService.emitPrivate(PlaybackQueueEvents.ITEM_PLAYED, { queueItemId: queueItem.queueItemId })

    // An update does not bring the database-generated columns back, so the row is re-read
    return await this.cinemaHistoryRepository.findOne({ where: { id: saved.id } })
  }

  /**
   * The user's viewings, newest first.
   */
  async query(user: User, dto: GetCinemaHistoryEntriesDto): Promise<[CinemaHistory[], number]> {
    const { take, skip, order, sort } = dto

    return await this.cinemaHistoryRepository.findAndCount({
      where: { user: { id: user.id } },
      take,
      skip,
      order: { [sort]: order || 'DESC' },
      relations: {
        video: true,
        movie: true,
        episode: { season: { show: true } },
      },
    })
  }

  /**
   * Deletes viewings. Deleting the row that carried a resume position is what takes a title
   * out of Continue Watching.
   */
  async deleteEntries(user: User, dto: DeleteCinemaHistoryEntriesDto): Promise<number> {
    if (!dto.ids?.length && !dto.all) {
      throw new BadRequestException('Pass the ids to delete, or all.')
    }

    const entries = await this.cinemaHistoryRepository.find({
      where: {
        user: { id: user.id },
        ...(dto.ids?.length ? { playbackEntryId: In(dto.ids) } : {}),
      },
    })

    if (!entries.length) {
      return 0
    }

    await this.cinemaHistoryRepository.remove(entries)

    return entries.length
  }

  /**
   * Everything the user started and has not finished, most recently watched first. One
   * entry per movie or episode, however many times it was started.
   */
  async continueWatching(user: User, dto: GetContinueWatchingDto): Promise<[CinemaHistory[], number]> {
    const { take, skip } = dto

    /*
      The newest row per movie or episode. A higher row id is always a later viewing, so
      MAX(id) picks it without a correlated lookup on the timestamps.
    */
    const latestPerItem = this.cinemaHistoryRepository.createQueryBuilder('latest')
      .select('MAX(latest.id)')
      .where('latest.user_id = :continueUserId')
      .andWhere('latest.completed = :continueCompleted')
      .andWhere('latest.position_seconds >= :continueMinSeconds')
      .groupBy('COALESCE(latest.movie_id, 0)')
      .addGroupBy('COALESCE(latest.episode_id, 0)')
      .addGroupBy('CASE WHEN latest.movie_id IS NULL AND latest.episode_id IS NULL THEN latest.video_id ELSE 0 END')

    return await this.cinemaHistoryRepository.createQueryBuilder('history')
      .leftJoinAndSelect('history.video', 'video')
      .leftJoinAndSelect('history.movie', 'movie')
      .leftJoinAndSelect('history.episode', 'episode')
      .leftJoinAndSelect('episode.season', 'season')
      .leftJoinAndSelect('season.show', 'show')
      .where(`history.id IN (${latestPerItem.getQuery()})`)
      .setParameters({
        continueUserId: user.id,
        continueCompleted: false,
        continueMinSeconds: CONTINUE_WATCHING_MIN_SECONDS,
      })
      /* Several viewings can land in the same millisecond, and a later row is a later
         viewing, so the row id breaks the tie rather than leaving the order to the database. */
      .orderBy('history.updatedAt', 'DESC')
      .addOrderBy('history.id', 'DESC')
      .take(take)
      .skip(skip)
      .getManyAndCount()
  }

  /**
   * The next episode of every show the user is in the middle of, with whatever they
   * finished most recently at the front.
   */
  async nextUp(user: User, dto: GetNextUpDto): Promise<[NextUpEntry[], number]> {
    const { take, skip } = dto

    const completedRows = await this.cinemaHistoryRepository.find({
      where: {
        user: { id: user.id },
        completed: true,
        episode: { id: Not(IsNull()) },
      },
      relations: { episode: { season: { show: true } } },
      order: { updatedAt: 'DESC' },
    })

    const completedEpisodeIds = new Set<number>()
    const lastCompletedByShow = new Map<number, Date>()
    const showsById = new Map<number, TvShow>()

    for (const row of completedRows) {
      const show = row.episode?.season?.show

      if (!show) {
        continue
      }

      completedEpisodeIds.add(row.episode.id)
      showsById.set(show.id, show)

      // Rows arrive newest first, so the first sighting of a show is its latest completion
      if (!lastCompletedByShow.has(show.id)) {
        lastCompletedByShow.set(show.id, row.updatedAt)
      }
    }

    if (!showsById.size) {
      return [[], 0]
    }

    const episodes = await this.tvEpisodeRepository.find({
      where: { season: { show: { id: In([...showsById.keys()]) } } },
      relations: { season: { show: true } },
    })

    const candidatesByShow = new Map<number, NextUpCandidate[]>()

    for (const episode of episodes) {
      const showRowId = episode.season?.show?.id

      if (!showRowId) {
        continue
      }

      candidatesByShow.set(showRowId, (candidatesByShow.get(showRowId) || []).concat({
        tvEpisodeId: episode.tvEpisodeId,
        seasonNumber: episode.season.number,
        number: episode.number,
        endNumber: episode.endNumber,
        completed: completedEpisodeIds.has(episode.id),
      }))
    }

    const episodesById = new Map(episodes.map((episode) => [episode.tvEpisodeId, episode]))

    const entries = [...lastCompletedByShow.entries()]
      .sort((a, b) => b[1].getTime() - a[1].getTime())
      .map(([showRowId, lastCompletedAt]) => {
        const next = pickNextUpEpisode(candidatesByShow.get(showRowId) || [])
        const episode = next ? episodesById.get(next.tvEpisodeId) : null

        return episode
          ? {
              show: showsById.get(showRowId),
              episode,
              seasonNumber: episode.season.number,
              videoId: null as string | null,
              lastCompletedAt,
            }
          : null
      })
      .filter((entry): entry is NextUpEntry => !!entry)

    const page = entries.slice(skip, skip + take)

    await this.attachPlayableVideos(page)

    return [page, entries.length]
  }

  /**
   * Gives each next-up entry the video the play button starts from.
   */
  private async attachPlayableVideos(entries: NextUpEntry[]): Promise<void> {
    if (!entries.length) {
      return
    }

    const links = await this.cinemaVideoRepository.find({
      where: {
        role: CinemaVideoRole.FEATURE,
        episode: { id: In(entries.map((entry) => entry.episode.id)) },
      },
      relations: { episode: true, video: true },
      order: { sortKey: 'ASC' },
    })

    const videoByEpisode = new Map<number, string>()

    for (const link of links) {
      if (link.episode && link.video && !videoByEpisode.has(link.episode.id)) {
        videoByEpisode.set(link.episode.id, link.video.videoId)
      }
    }

    for (const entry of entries) {
      entry.videoId = videoByEpisode.get(entry.episode.id) ?? null
    }
  }
}
