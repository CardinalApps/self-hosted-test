import { Injectable, Logger } from '@nestjs/common'
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm'
import { Repository, DataSource } from 'typeorm'

import { PlaybackQueue } from './playback-queue.entity'

import { EventService } from '../event/event.service'
import { User } from '../user/user.entity'

import { QueryPlaybackQueuesDto } from './dtos/QueryPlaybackQueue.dto'
import { CreatePlaybackQueueDto } from './dtos/CreatePlaybackQueue.dto'
import { LibraryService } from '../library/library.service'
import { DynamicPlayback } from './dynamic-playback-queue.service'
import { StaticPlayback } from './static-playback-queue.service'

@Injectable()
export class QueueService {
  constructor(
    @InjectDataSource()
    private dataSource: DataSource,
    @InjectRepository(PlaybackQueue)
    private queueRepository: Repository<PlaybackQueue>,
    private readonly eventService: EventService,
    private readonly staticQueueService: StaticPlayback,
    private readonly dynamicQueueService: DynamicPlayback,
    private readonly libraryService: LibraryService,
  ) {}

  /**
   * Create a queue.
   */
  async create(createQueueDto: CreatePlaybackQueueDto, user: User): Promise<PlaybackQueue> {
    const {
      type,
      dynamicType,
      seedMediaType,
      seedMediaId,
      libraries,
      staticItems,
    } = createQueueDto

    // Throws 400/404 before anything is written when a required seed is missing or unknown
    await this.dynamicQueueService.validateSeed(createQueueDto)

    const libraryEntities = libraries
      ? await Promise.all(libraries.map((lib) => this.libraryService.getLibrary(lib.libraryId)))
      : undefined

    const saved = await this.queueRepository.save({
      user,
      type,
      dynamicType,
      seedMediaType,
      seedMediaId,
      libraries: libraryEntities,
    })

    try {
      if (type === 'static') {
        await this.staticQueueService.initStaticQueue(saved, staticItems)
      } else if (type === 'dynamic') {
        await this.dynamicQueueService.initDynamicQueue(saved)
      }
    } catch (error) {
      // Best effort: a failed cleanup must not mask the original error
      await this.delete(saved.id).catch((cleanupError) => Logger.error(cleanupError, 'Playback'))
      throw error
    }

    return await this.get(saved.id, user)
  }

  /**
   * Gets one of the user's queues with all of the necessary joins for the frontend.
   */
  async get(id: number | string, user: User): Promise<PlaybackQueue | null> {
    const where = typeof id === 'number' ? { id: id } : { queueId: id }

    const queue = await this.queueRepository.find({
      where: {
        ...where,
        user: {
          id: user.id,
        },
      },
      relations: {
        user: true,
        libraries: true,
        items: true,
      },
      order: {
        items: {
          position: 'ASC',
        },
      },
    })

    if (!queue.length) {
      return null
    }

    return queue[0]
  }

  /**
   * Whether the queue exists and belongs to the user, without loading it.
   */
  async isOwnedBy(queueId: string, user: User): Promise<boolean> {
    return await this.queueRepository.exists({
      where: {
        queueId,
        user: {
          id: user.id,
        },
      },
    })
  }

  /**
   * Returns the user's queues according to the query.
   */
  async query(user: User, queryPlaybackQueuesDto: QueryPlaybackQueuesDto): Promise<[PlaybackQueue[], number]> {
    const { take, skip, order, sort, type } = queryPlaybackQueuesDto

    return await this.queueRepository.findAndCount({
      take,
      skip,
      where: {
        user: {
          id: user.id,
        },
        ...(type ? { type } : {}),
      },
      relations: {
        user: true,
        libraries: true,
      },
      order: {
        [sort]: order,
      },
    })
  }

  /**
   * Delete a queue.
   */
  async delete(id: string | number): Promise<boolean> {
    const where = typeof id === 'number' ? { id: id } : { queueId: id }

    const invite = await this.queueRepository.delete(where)

    return !!invite.affected
  }
}
