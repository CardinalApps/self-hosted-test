import {
  Entity,
  Column,
  Index,
  ManyToOne,
  JoinColumn,
  OneToOne,
} from 'typeorm'

import { UuidColumn } from '../../decorators/UuidColumn.decorator'

import { BaseEntity } from '../../entities/base.entity'

import { User } from '../user/user.entity'
import { Video } from '../video/video.entity'
import { Movie } from '../movie/movie.entity'
import { TvEpisode } from '../tv/tv-episode.entity'
import { PlaybackQueueItem } from '../playback-queue/playback-queue-item.entity'

/**
 * One viewing. The queue item is the upsert key, so playing the same episode again
 * tomorrow is a second row rather than an overwrite, exactly as MusicHistory works.
 *
 * The movie and episode links are denormalized from the video's cinema link at write
 * time on purpose: de-indexing and re-indexing a file gives it a new Video row, and the
 * history has to stay attached to the movie for Continue Watching to survive it.
 */
@Entity()
@Index(['user', 'movie'])
@Index(['user', 'episode'])
@Index(['user', 'updatedAt'])
@Index(['createdAt'])
export class CinemaHistory extends BaseEntity {
  @UuidColumn()
  playbackEntryId: string

  @Index({ unique: true })
  @OneToOne(() => PlaybackQueueItem, (queueItem) => queueItem.cinemaHistory, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn()
  queueItem?: PlaybackQueueItem

  @ManyToOne(() => User, (user) => user.id, { onDelete: 'CASCADE' })
  @JoinColumn()
  user: User

  @ManyToOne(() => Video, { onDelete: 'CASCADE' })
  @JoinColumn()
  video: Video

  @ManyToOne(() => Movie, { onDelete: 'CASCADE', nullable: true })
  @JoinColumn()
  movie?: Movie

  @ManyToOne(() => TvEpisode, { onDelete: 'CASCADE', nullable: true })
  @JoinColumn()
  episode?: TvEpisode

  @Column({ type: 'float', default: 0 })
  positionSeconds: number

  @Column({ type: 'float', default: 0 })
  progress: number

  // Sticky once progress reaches the watched threshold; watching again never un-watches
  @Column({ default: false })
  completed: boolean
}
