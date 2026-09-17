import {
  Entity,
  Column,
  Index,
  ManyToMany,
} from 'typeorm'

import { UuidColumn } from '../../decorators/UuidColumn.decorator'

import { BaseEntity } from '../../entities/base.entity'
import { Movie } from '../movie/movie.entity'
import { TvShow } from '../tv/tv-show.entity'

/**
 * Genres shared by movies and shows. Cinema keeps its own genre table rather
 * than reusing the music one; the vocabularies do not overlap.
 */
@Entity()
@Index(['name'])
export class CinemaGenre extends BaseEntity {
  @Index({ unique: true })
  @UuidColumn()
  cinemaGenreId: string

  @ManyToMany(() => Movie, (movie) => movie.genres, { onDelete: 'CASCADE' })
  movies?: Movie[]

  @ManyToMany(() => TvShow, (tvShow) => tvShow.genres, { onDelete: 'CASCADE' })
  shows?: TvShow[]

  @Column()
  name: string

  @Column({ nullable: true })
  sortName?: string
}

export class CinemaGenreComputed extends CinemaGenre {
  numEntries?: number
}
