import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'

import { CinemaVideo } from './cinema-video.entity'
import { CinemaGenre } from './cinema-genre.entity'
import { CinemaArtwork } from './cinema-artwork.entity'
import { CinemaArtworkService } from './cinema-artwork.service'
import { CinemaArtworkController } from './cinema-artwork.controller'
import { CinemaService } from './cinema.service'
import { CinemaController } from './cinema.controller'

import { Video } from '../video/video.entity'
import { Movie } from '../movie/movie.entity'
import { TvShow } from '../tv/tv-show.entity'
import { TvEpisode } from '../tv/tv-episode.entity'
import { VideoModule } from '../video/video.module'

@Module({
  imports: [
    TypeOrmModule.forFeature([CinemaVideo, CinemaGenre, CinemaArtwork, Video, Movie, TvShow, TvEpisode]),
    VideoModule,
  ],
  exports: [
    TypeOrmModule,
    CinemaArtworkService,
    CinemaService,
  ],
  providers: [
    CinemaArtworkService,
    CinemaService,
  ],
  controllers: [
    CinemaArtworkController,
    CinemaController,
  ],
})
export class CinemaModule {}
