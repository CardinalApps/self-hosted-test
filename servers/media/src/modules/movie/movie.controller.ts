import { Controller, Get, Param, Query } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'

import { MovieService, MovieListItem } from './movie.service'

import { GetMovieDto } from './dtos/GetMovie.dto'
import { GetMoviesDto } from './dtos/GetMovies.dto'

import { MovieDetail } from '../cinema/types'
import { CurrentUser } from '../../decorators/CurrentUser.decorator'
import { StandardEndpoint } from '../../decorators/StandardEndpoint.decorator'

@Controller('cinema')
@ApiTags('Cinema')
export class MovieController {
  constructor(private readonly movieService: MovieService) {}

  /**
   * Query movies.
   */
  @Get('/movies')
  @StandardEndpoint({
    summary: 'Query movies.',
    description: 'Sortable by title, year or the date the movie was indexed. `q` searches the title, `genre` takes a cinema genre id, `watched` filters on whether this user finished the movie, and `libraries` restricts the results to the files under those libraries.',
    capabilities: ['Movies.Read'],
  })
  async getMovies(@CurrentUser() user, @Query() query: GetMoviesDto): Promise<[MovieListItem[], number]> {
    return await this.movieService.query(query, user)
  }

  /**
   * Get a single movie.
   */
  @Get('/movie/:id')
  @StandardEndpoint({
    summary: 'Get a single movie.',
    description: 'The movie with its versions (each one the parts of one edition or resolution, with the video, its embedded tracks and its chapters), the sidecar subtitle files read from disk at request time, the extras, the genres, the artwork rows and this user\'s resume position.',
    capabilities: ['Movies.Read'],
    errors: {
      400: [],
    },
  })
  async getMovie(@CurrentUser() user, @Param() { id }: GetMovieDto): Promise<MovieDetail> {
    return await this.movieService.get(id, user)
  }
}
