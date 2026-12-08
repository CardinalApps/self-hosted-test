import {
  Entity,
  Column,
  ManyToOne,
  OneToOne,
} from 'typeorm'
import { ApiProperty } from '@nestjs/swagger'

import { UuidColumn } from '../../decorators/UuidColumn.decorator'

import { BaseEntity } from '../../entities/base.entity'
import { PlaybackQueue } from './playback-queue.entity'
import { MusicHistory } from '../music-history/music-history.entity'
import { CinemaHistory } from '../cinema-history/cinema-history.entity'

/**
 * What a queue item points at. The column is a varchar, so widening this list leaves the
 * frozen playback_queue_item table alone.
 */
export const PlaybackQueueItemMediaType = {
  MUSIC_TRACK: 'music_track',
  VIDEO: 'video',
} as const

export type PlaybackQueueItemMediaType = typeof PlaybackQueueItemMediaType[keyof typeof PlaybackQueueItemMediaType]

@Entity()
export class PlaybackQueueItem extends BaseEntity {
  @UuidColumn({ unique: true })
  queueItemId: string

  @ManyToOne(() => PlaybackQueue, (playbackQueue) => playbackQueue.items, { onDelete: 'CASCADE' })
  queue: PlaybackQueue

  @OneToOne(() => MusicHistory, (musicHistory) => musicHistory.queueItem, { nullable: true })
  history?: MusicHistory

  @OneToOne(() => CinemaHistory, (cinemaHistory) => cinemaHistory.queueItem, { nullable: true })
  cinemaHistory?: CinemaHistory

  /*
    A video item's mediaId is the public videoId, never a movie or episode id: an item has
    to be one playable file. The decorator is what keeps the generated spec honest, since
    the swagger plugin degrades a string union to `type: object` on its own.
  */
  @ApiProperty({ enum: Object.values(PlaybackQueueItemMediaType) })
  @Column({ nullable: false })
  mediaType: PlaybackQueueItemMediaType

  @Column({ nullable: false })
  mediaId: string

  /*
    Fractionally indexed, so that reordering an item only ever rewrites that one row:
    a moved item takes the midpoint of the two items it was dropped between. Positions
    are therefore ordered but not contiguous. Double precision (float8) matches the
    range of a JS number, which the midpoint arithmetic relies on.
  */
  @Column({ type: 'double precision', nullable: false })
  position: number
}
