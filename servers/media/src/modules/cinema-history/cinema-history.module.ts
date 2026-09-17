import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'

import { CinemaHistory } from './cinema-history.entity'
import { CinemaHistoryService } from './cinema-history.service'
import { CinemaHistoryController } from './cinema-history.controller'

import { CinemaVideo } from '../cinema/cinema-video.entity'
import { PlaybackQueueItem } from '../playback-queue/playback-queue-item.entity'
import { TvEpisode } from '../tv/tv-episode.entity'
import { Video } from '../video/video.entity'
import { EventModule } from '../event/event.module'

@Module({
  imports: [
    TypeOrmModule.forFeature([CinemaHistory, CinemaVideo, PlaybackQueueItem, TvEpisode, Video]),
    EventModule,
  ],
  exports: [
    TypeOrmModule,
    CinemaHistoryService,
  ],
  providers: [CinemaHistoryService],
  controllers: [CinemaHistoryController],
})
export class CinemaHistoryModule {}
