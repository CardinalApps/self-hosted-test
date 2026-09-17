import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'

import { TvShow } from './tv-show.entity'
import { TvSeason } from './tv-season.entity'
import { TvEpisode } from './tv-episode.entity'
import { TvService } from './tv.service'
import { TvController } from './tv.controller'

import { CinemaVideo } from '../cinema/cinema-video.entity'
import { CinemaModule } from '../cinema/cinema.module'
import { CinemaHistory } from '../cinema-history/cinema-history.entity'
import { Rating } from '../rating/rating.entity'
import { LibraryModule } from '../library/library.module'

@Module({
  imports: [
    TypeOrmModule.forFeature([TvShow, TvSeason, TvEpisode, CinemaVideo, CinemaHistory, Rating]),
    CinemaModule,
    LibraryModule,
  ],
  exports: [
    TypeOrmModule,
    TvService,
  ],
  providers: [TvService],
  controllers: [TvController],
})
export class TvModule {}
