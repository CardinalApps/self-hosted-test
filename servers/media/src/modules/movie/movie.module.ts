import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'

import { Movie } from './movie.entity'
import { MovieService } from './movie.service'
import { MovieController } from './movie.controller'

import { CinemaVideo } from '../cinema/cinema-video.entity'
import { CinemaModule } from '../cinema/cinema.module'
import { CinemaHistory } from '../cinema-history/cinema-history.entity'
import { Rating } from '../rating/rating.entity'
import { LibraryModule } from '../library/library.module'

@Module({
  imports: [
    TypeOrmModule.forFeature([Movie, CinemaVideo, CinemaHistory, Rating]),
    CinemaModule,
    LibraryModule,
  ],
  exports: [
    TypeOrmModule,
    MovieService,
  ],
  providers: [MovieService],
  controllers: [MovieController],
})
export class MovieModule {}
