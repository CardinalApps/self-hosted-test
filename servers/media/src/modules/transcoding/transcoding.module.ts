import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'

import { Video } from '../video/video.entity'
import { TranscodingService } from './transcoding.service'
import { HlsController } from './hls/hls.controller'
import { HlsSessionService } from './hls/hls-session.service'

@Module({
  imports: [TypeOrmModule.forFeature([Video])],
  exports: [TranscodingService],
  providers: [TranscodingService, HlsSessionService],
  controllers: [HlsController],
})
export class TranscodingModule {}
