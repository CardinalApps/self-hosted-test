import {
  Entity,
  Column,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm'

import { BaseEntity } from '../../entities/base.entity'
import { Video } from './video.entity'

@Entity()
@Index(['video'])
export class VideoChapter extends BaseEntity {
  @ManyToOne(() => Video, (video) => video.chapters, { onDelete: 'CASCADE' })
  @JoinColumn()
  video: Video

  @Column({ type: 'integer' })
  chapterIndex: number

  @Column({ type: 'integer' })
  startMs: number

  @Column({ type: 'integer', nullable: true })
  endMs?: number

  @Column({ nullable: true })
  title?: string
}
