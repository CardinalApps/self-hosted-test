import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'

import { Video } from './video.entity'
import { VideoStream } from './video-stream.entity'
import { VideoChapter } from './video-chapter.entity'
import { VideoMetadata } from './video-metadata.entity'

import { File } from '../indexing/entities/file.entity'
import { VideoProbeService } from './video-probe.service'
import { VideoStreamService } from './video-stream.service'

@Module({
  imports: [
    TypeOrmModule.forFeature([File, Video, VideoStream, VideoChapter, VideoMetadata]),
  ],
  exports: [
    TypeOrmModule,
    VideoProbeService,
    VideoStreamService,
  ],
  providers: [VideoProbeService, VideoStreamService],
  controllers: [],
})
export class VideoModule {}
