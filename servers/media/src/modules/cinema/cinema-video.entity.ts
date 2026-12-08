import {
  Entity,
  Column,
  Index,
  ManyToOne,
  OneToOne,
  JoinColumn,
} from 'typeorm'

import { UuidColumn } from '../../decorators/UuidColumn.decorator'

import { BaseEntity } from '../../entities/base.entity'
import { Video } from '../video/video.entity'
import { Movie } from '../movie/movie.entity'
import { TvShow } from '../tv/tv-show.entity'
import { TvSeason } from '../tv/tv-season.entity'
import { TvEpisode } from '../tv/tv-episode.entity'
import { CinemaExtraType, CinemaVideoRole } from './enums'

/**
 * What one video file means in the Cinema library: which movie or episode it
 * belongs to, which version or part of it this file is, and the folders the
 * artwork job and the detail endpoints look in.
 *
 * Season and show links exist for season-level and show-level extras.
 */
@Entity()
@Index(['movie'])
@Index(['episode'])
@Index(['season'])
@Index(['show'])
@Index(['role'])
export class CinemaVideo extends BaseEntity {
  @Index({ unique: true })
  @UuidColumn()
  cinemaVideoId: string

  // The link row owns the join column; Video.cinemaVideo is the inverse side
  @Index({ unique: true })
  @OneToOne(() => Video, (video) => video.cinemaVideo, { onDelete: 'CASCADE' })
  @JoinColumn()
  video: Video

  @ManyToOne(() => Movie, (movie) => movie.videos, { onDelete: 'CASCADE', nullable: true })
  @JoinColumn()
  movie?: Movie

  @ManyToOne(() => TvEpisode, (tvEpisode) => tvEpisode.videos, { onDelete: 'CASCADE', nullable: true })
  @JoinColumn()
  episode?: TvEpisode

  @ManyToOne(() => TvSeason, { onDelete: 'CASCADE', nullable: true })
  @JoinColumn()
  season?: TvSeason

  @ManyToOne(() => TvShow, { onDelete: 'CASCADE', nullable: true })
  @JoinColumn()
  show?: TvShow

  @Column({ type: 'text' })
  role: CinemaVideoRole

  @Column({ nullable: true })
  edition?: string

  @Column({ type: 'integer', nullable: true })
  partNumber?: number

  @Column({ nullable: true })
  versionLabel?: string

  @Column({ type: 'text', nullable: true })
  extraType?: CinemaExtraType

  @Column({ nullable: true })
  extraTitle?: string

  // Relative to the media directory, like File.relativePath
  @Column({ nullable: true })
  itemFolder?: string

  @Column({ nullable: true })
  seasonFolder?: string

  @Column({ nullable: true })
  showFolder?: string

  // Orders the versions and parts of one movie or episode deterministically
  @Column()
  sortKey: string
}
