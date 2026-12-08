import { Injectable } from '@nestjs/common'
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm'
import { Repository, DataSource } from 'typeorm'

import { MusicHistory } from './music-history.entity'

import { MusicTrackService } from '../music-track/music-track.service'
import { EventService } from '../event/event.service'
import { User } from '../user/user.entity'
import { CreateMusicHistoryEntryDto } from './dtos/CreateMusicHistoryEntry.dto'
import { GetMusicHistoryEntriesDto } from './dtos/GetMusicHistoryEntries.dto'
import { PlaybackQueueItem } from '../playback-queue/playback-queue-item.entity'
import { PlaybackQueueEvents } from '../playback-queue/events'

@Injectable()
export class MusicHistoryService {
  constructor(
    @InjectDataSource()
    private dataSource: DataSource,

    @InjectRepository(MusicHistory)
    private musicHistoryRepository: Repository<MusicHistory>,

    @InjectRepository(PlaybackQueueItem)
    private playbackQueueItemRepository: Repository<PlaybackQueueItem>,

    private readonly musicTrackService: MusicTrackService,
    private readonly eventService: EventService,
  ) {}

  /**
   * Add an entry to a user's playback history.
   */
  async upsertPlaybackEntry(user: User, createMusicHistoryEntryDto: CreateMusicHistoryEntryDto): Promise<MusicHistory> {
    // Another user's queue item is treated like an unknown one: the listen is saved, but not linked to it
    const queueItem = await this.playbackQueueItemRepository.findOne({
      where: {
        queueItemId: createMusicHistoryEntryDto.queueItemId,
        queue: {
          user: {
            id: user.id,
          },
        },
      },
    })

    const historyEntry = queueItem
      ? await this.musicHistoryRepository.findOne({
          where: {
            queueItem: {
              id: queueItem.id,
            },
            user: {
              id: user.id,
            },
          },
        })
      : null

    const track = await this.musicTrackService.get(createMusicHistoryEntryDto.trackId)
    const progress = track?.duration
      ? createMusicHistoryEntryDto.seconds / track.duration
      : 0

    const rounded = progress > 0.991
      ? 1
      : progress

    const saved = await this.musicHistoryRepository.save({
      ...(historyEntry ? { id: historyEntry.id } : {}),
      queueItem,
      progress: rounded,
      user,
      track,
    })

    // Playing a queue item is what tells dynamic queues to generate more items in time
    if (queueItem) {
      this.eventService.emitPrivate(PlaybackQueueEvents.ITEM_PLAYED, { queueItemId: queueItem.queueItemId })
    }

    return saved
  }

  /**
   * Returns the user's history entries according to the query.
   */
  async query(user: User, getPlaybackEntriesDto: GetMusicHistoryEntriesDto): Promise<[MusicHistory[], number]> {
    const { take, skip, order, sort } = getPlaybackEntriesDto
    return await this.musicHistoryRepository.findAndCount({
      where: {
        user: {
          id: user.id,
        },
      },
      take,
      skip,
      order: {
        [sort]: order,
      },
      relations: {
        track: {
          release: true,
          artists: true,
        },
        user: true,
      },
    })
  }
}
