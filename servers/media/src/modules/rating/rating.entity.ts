import {
  Entity,
  Column,
  ManyToOne,
  JoinColumn,
  Unique,
} from 'typeorm'
import { ApiProperty } from '@nestjs/swagger'

import { UuidColumn } from '../../decorators/UuidColumn.decorator'
import { BaseEntity } from '../../entities/base.entity'
import { User } from '../user/user.entity'

export const RatingMediaType = {
  MUSIC_TRACK: 'music_track',
  MOVIE: 'movie',
  TV_SHOW: 'tv_show',
  TV_EPISODE: 'tv_episode',
} as const

export type RatingMediaType = typeof RatingMediaType[keyof typeof RatingMediaType]

@Entity()
@Unique(['user', 'mediaType', 'mediaId'])
export class Rating extends BaseEntity {
  @UuidColumn()
  ratingId: string

  @Column({ type: 'float' })
  rating: number

  // Without this the swagger plugin degrades the string union to `type: object`
  @ApiProperty({ enum: Object.values(RatingMediaType) })
  @Column()
  mediaType: RatingMediaType

  @Column()
  mediaId: string

  @ManyToOne(() => User, (user) => user.id, { onDelete: 'CASCADE' })
  @JoinColumn()
  user: User
}
