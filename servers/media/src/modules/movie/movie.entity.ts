import {
  Entity,
  Column,
  Index,
  OneToMany,
  ManyToMany,
  JoinTable,
} from 'typeorm'

import { UuidColumn } from '../../decorators/UuidColumn.decorator'

import { BaseEntity } from '../../entities/base.entity'
import { CinemaGenre } from '../cinema/cinema-genre.entity'
import { CinemaVideo } from '../cinema/cinema-video.entity'

/**
 * One movie in the Cinema library. Identity comes from the folder and file
 * names, never from container tags; everything else is enrichment.
 *
 * `identityKey` is unique over live rows through a partial unique index created
 * at boot, because a plain unique constraint would count soft-deleted rows and
 * a de-indexed movie could then never come back.
 */
@Entity()
@Index(['title'])
@Index(['sortTitle'])
@Index(['year'])
@Index(['createdAt'])
export class Movie extends BaseEntity {
  @Index({ unique: true })
  @UuidColumn()
  movieId: string

  @ManyToMany(() => CinemaGenre, (cinemaGenre) => cinemaGenre.movies, { onDelete: 'CASCADE' })
  @JoinTable()
  genres?: CinemaGenre[]

  @OneToMany(() => CinemaVideo, (cinemaVideo) => cinemaVideo.movie, { onDelete: 'CASCADE' })
  videos?: CinemaVideo[]

  @Column()
  title: string

  @Column({ nullable: true })
  sortTitle?: string

  @Column({ type: 'integer', nullable: true })
  year?: number

  @Index()
  @Column()
  identityKey: string

  @Column({ type: 'text', nullable: true })
  overview?: string

  @Column({ type: 'text', nullable: true })
  tagline?: string

  @Column({ nullable: true })
  contentRating?: string

  @Column({ nullable: true })
  releaseDate?: string

  // From the primary version, denormalized at index time
  @Column({ type: 'float', nullable: true })
  runtimeSeconds?: number

  // The primary version's resolution label, denormalized at index time
  @Column({ nullable: true })
  primaryVersionLabel?: string

  @Column({ nullable: true })
  studio?: string

  @Column({ nullable: true })
  imdbId?: string

  @Column({ nullable: true })
  tmdbId?: string

  @Column({ nullable: true })
  tvdbId?: string
}

export class MovieComputed extends Movie {
  numEntries?: number
}
