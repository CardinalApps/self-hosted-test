import {
  Entity,
  Column,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm'

import { BaseEntity } from '../../entities/base.entity'
import { Video } from './video.entity'

import { EmbeddedMetadataType } from '../../utils/file'
import { unstringifyIfPrimitive } from '../../utils/transformers'

export type VideoMetadataSource = 'embedded' | 'fs-stat' | 'fs-structure' | 'sidecar-nfo' | 'match-override'

/**
 * Key/value rows, one per flattened probe tag, in the same shape as MusicTrackMetadata.
 * Interpreters read these rows rather than the probe object, so re-interpreting after a
 * re-probe costs nothing.
 */
@Entity()
@Index(['video', 'metaKey'])
export class VideoMetadata extends BaseEntity {
  @ManyToOne(() => Video, (video) => video.metadata, { onDelete: 'CASCADE' })
  @JoinColumn()
  video: Video

  @Column({ type: 'text', nullable: true })
  metadataType?: EmbeddedMetadataType

  @Column({ type: 'text' })
  metadataFormat: VideoMetadataSource

  @Column()
  metaKey: string

  @Column({
    nullable: true,
    transformer: {
      from: (val) => unstringifyIfPrimitive(val),
      to: (val) => String(val),
    },
  })
  metaValue?: string
}
