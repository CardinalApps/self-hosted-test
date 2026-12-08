import {
  Entity,
  Column,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm'

import { BaseEntity } from '../../entities/base.entity'
import { Video } from './video.entity'

export type VideoStreamKind = 'video' | 'audio' | 'subtitle'

/**
 * One embedded track of a video file. External subtitle files are never stored here; the
 * detail endpoints list them live from the video's folder.
 */
@Entity()
@Index(['video', 'kind'])
export class VideoStream extends BaseEntity {
  @ManyToOne(() => Video, (video) => video.streams, { onDelete: 'CASCADE' })
  @JoinColumn()
  video: Video

  @Column({ type: 'integer' })
  streamIndex: number

  @Column({ type: 'text' })
  kind: VideoStreamKind

  @Column()
  codec: string

  @Column({ nullable: true })
  codecString?: string

  // ISO 639-2 or BCP-47 as written in the container
  @Column({ nullable: true })
  language?: string

  @Column({ nullable: true })
  title?: string

  @Column({ default: false })
  isDefault: boolean

  @Column({ default: false })
  isForced: boolean

  @Column({ default: false })
  isHearingImpaired: boolean

  @Column({ type: 'integer', nullable: true })
  channels?: number

  @Column({ nullable: true })
  channelLayout?: string

  @Column({ type: 'integer', nullable: true })
  sampleRate?: number

  @Column({ type: 'integer', nullable: true })
  width?: number

  @Column({ type: 'integer', nullable: true })
  height?: number

  @Column({ type: 'float', nullable: true })
  bitrate?: number
}
