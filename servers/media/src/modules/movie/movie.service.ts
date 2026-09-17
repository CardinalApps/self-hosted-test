import { Injectable, NotFoundException } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { In, Repository } from 'typeorm'

import { Movie } from './movie.entity'
import { GetMoviesDto } from './dtos/GetMovies.dto'

import { CinemaVideo } from '../cinema/cinema-video.entity'
import { CinemaService } from '../cinema/cinema.service'
import { CinemaArtwork } from '../cinema/cinema-artwork.entity'
import { CinemaArtworkOwnerType, CinemaVideoRole } from '../cinema/enums'
import { MovieDetail } from '../cinema/types'
import { CinemaHistory } from '../cinema-history/cinema-history.entity'
import { buildResumeState } from '../cinema-history/resume'

import { LibraryService } from '../library/library.service'
import { Rating, RatingMediaType } from '../rating/rating.entity'
import { FAVORITE_THRESHOLD } from '../rating/rating.service'
import { User } from '../user/user.entity'

export type MovieListItem = Movie & {
  watched: boolean
  rating: number | null
  // Only present when the caller asked for it
  artwork?: CinemaArtwork[]
}

@Injectable()
export class MovieService {
  constructor(
    @InjectRepository(Movie)
    private movieRepository: Repository<Movie>,

    @InjectRepository(CinemaVideo)
    private cinemaVideoRepository: Repository<CinemaVideo>,

    @InjectRepository(CinemaHistory)
    private cinemaHistoryRepository: Repository<CinemaHistory>,

    @InjectRepository(Rating)
    private ratingRepository: Repository<Rating>,

    private readonly libraryService: LibraryService,
    private readonly cinemaService: CinemaService,
  ) {}

  /**
   * Returns the total number of movies.
   */
  async count(): Promise<number> {
    return this.movieRepository.count()
  }

  /**
   * Returns movies.
   */
  async query(getMoviesDto: GetMoviesDto, user?: User): Promise<[MovieListItem[], number]> {
    const {
      take,
      skip,
      order,
      orderBy,
      genres,
      artwork,
      genre,
      q,
      watched,
      favorites,
      libraries,
    } = getMoviesDto

    // Both are per-user facts; without a user there is nothing to filter against
    if ((favorites || watched !== undefined) && !user) {
      return [[], 0]
    }

    const qb = this.movieRepository.createQueryBuilder('movie')

    if (genres) qb.leftJoinAndSelect('movie.genres', 'genres')

    /*
      Every version of a movie hangs off a file, and a soft-deleted file must not surface a
      ghost version, so the chain down to `file` is an inner join whether or not the caller
      asked to filter by library. TypeORM puts the deleted_at check on the join condition.
    */
    qb.leftJoin('movie.videos', 'cv')
      .leftJoin('cv.video', 'video')

    if (libraries?.length) {
      const libraryEntities = await this.libraryService.getLibraries(libraries)
      qb.innerJoin('video.file', ...this.libraryService.createJoinArgs(libraryEntities))
    } else {
      qb.innerJoin('video.file', 'file')
    }

    if (genre) {
      qb.innerJoin('movie.genres', 'filterGenre', 'filterGenre.cinemaGenreId = :genreId', { genreId: genre })
    }

    if (q) {
      qb.andWhere(
        '(LOWER(movie.title) LIKE :movieSearch OR LOWER(movie.sortTitle) LIKE :movieSearch)',
        { movieSearch: `%${q.toLowerCase()}%` },
      )
    }

    if (watched !== undefined) {
      const watchedSubQuery = this.cinemaHistoryRepository.createQueryBuilder('watchedHistory')
        .select('1')
        .where('watchedHistory.movie = movie.id')
        .andWhere('watchedHistory.user = :watchedUserId')
        .andWhere('watchedHistory.completed = :watchedCompleted')

      qb.andWhere(`${watched ? 'EXISTS' : 'NOT EXISTS'} (${watchedSubQuery.getQuery()})`)
      qb.setParameters({ watchedUserId: user.id, watchedCompleted: true })
    }

    // One rating row per user and movie, so this join cannot duplicate movies
    if (favorites) {
      qb.innerJoin(
        Rating,
        'favorite',
        'favorite.media_type = :favoriteMediaType AND favorite.media_id = movie.movie_id AND favorite.user_id = :favoriteUserId AND favorite.rating = :favoriteThreshold',
        {
          favoriteMediaType: RatingMediaType.MOVIE,
          favoriteUserId: user.id,
          favoriteThreshold: FAVORITE_THRESHOLD,
        },
      )
    }

    qb.orderBy(orderBy === 'title' ? 'movie.sortTitle' : `movie.${orderBy}`, order || 'ASC')
      .take(take)
      .skip(skip)

    const [movies, total] = await qb.getManyAndCount()
    const decorated = await this.decorate(movies, user)

    if (artwork) {
      const byOwner = await this.cinemaService.getArtworkForOwners(
        CinemaArtworkOwnerType.MOVIE,
        decorated.map((movie) => movie.movieId),
      )
      for (const movie of decorated) {
        movie.artwork = byOwner.get(movie.movieId) || []
      }
    }

    return [decorated, total]
  }

  /**
   * One movie with everything the detail page needs: its versions and their parts, the
   * extras, the genres, the artwork rows, and where this user left off.
   */
  async get(movieId: string, user?: User): Promise<MovieDetail> {
    const movie = await this.movieRepository.findOne({
      where: { movieId },
      relations: { genres: true },
    })

    if (!movie) {
      throw new NotFoundException('Movie not found.')
    }

    const links = await this.cinemaVideoRepository.find({
      where: { movie: { id: movie.id } },
      relations: { video: { file: true } },
      order: { sortKey: 'ASC' },
    })

    const features = links.filter((link) => link.role === CinemaVideoRole.FEATURE)
    const extras = links.filter((link) => link.role === CinemaVideoRole.EXTRA)

    const [featureDetails, extraDetails, artwork] = await Promise.all([
      this.cinemaService.buildVideoDetails(features),
      this.cinemaService.buildVideoDetails(extras),
      this.cinemaService.getArtwork(CinemaArtworkOwnerType.MOVIE, movie.movieId),
    ])

    const [decorated] = await this.decorate([movie], user)

    return {
      ...decorated,
      genres: movie.genres || [],
      artwork,
      versions: this.cinemaService.groupVersions(featureDetails),
      extras: extraDetails,
      resume: await this.getResume(movie.id, user),
    }
  }

  /**
   * The user's newest unfinished viewing of this movie, which is what the play button
   * offers to resume from.
   */
  private async getResume(movieRowId: number, user?: User) {
    if (!user) {
      return null
    }

    const entry = await this.cinemaHistoryRepository.findOne({
      where: {
        user: { id: user.id },
        movie: { id: movieRowId },
        completed: false,
      },
      relations: { video: true },
      // The row id breaks a same-millisecond tie, so the newest viewing is deterministic
      order: { updatedAt: 'DESC', id: 'DESC' },
    })

    return buildResumeState(entry)
  }

  /**
   * Attaches the per-user facts the grid renders: the watched badge and the rating.
   */
  private async decorate(movies: Movie[], user?: User): Promise<MovieListItem[]> {
    if (!user || !movies.length) {
      return movies.map((movie) => ({ ...movie, watched: false, rating: null }))
    }

    const rowIds = movies.map((movie) => movie.id)

    const [watchedRows, ratings] = await Promise.all([
      this.cinemaHistoryRepository.find({
        where: { user: { id: user.id }, movie: { id: In(rowIds) }, completed: true },
        relations: { movie: true },
      }),
      this.ratingRepository.find({
        where: {
          user: { id: user.id },
          mediaType: RatingMediaType.MOVIE,
          mediaId: In(movies.map((movie) => movie.movieId)),
        },
      }),
    ])

    const watched = new Set(watchedRows.map((row) => row.movie?.id))
    const ratingByMovie = new Map(ratings.map((row) => [row.mediaId, row.rating]))

    return movies.map((movie) => ({
      ...movie,
      watched: watched.has(movie.id),
      rating: ratingByMovie.get(movie.movieId) ?? null,
    }))
  }
}
