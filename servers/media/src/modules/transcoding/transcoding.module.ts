import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'

import { Video } from '../video/video.entity'
import { VideoModule } from '../video/video.module'
import { TranscodingService } from './transcoding.service'
import { HlsController } from './hls/hls.controller'
import { HlsSessionService } from './hls/hls-session.service'
import { PlaybackController } from './playback/playback.controller'
import { PlaybackService } from './playback/playback.service'
import { TranscodeBenchController } from './bench/bench.controller'

@Module({
  imports: [TypeOrmModule.forFeature([Video]), VideoModule],
  exports: [TranscodingService],
  providers: [TranscodingService, HlsSessionService, PlaybackService],
  controllers: [PlaybackController, HlsController, TranscodeBenchController],
})
export class TranscodingModule {}
