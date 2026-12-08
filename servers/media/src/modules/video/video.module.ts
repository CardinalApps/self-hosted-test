import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'

import { Video } from './video.entity'
import { VideoStream } from './video-stream.entity'
import { VideoChapter } from './video-chapter.entity'
import { VideoMetadata } from './video-metadata.entity'

import { File } from '../indexing/entities/file.entity'
import { VideoProbeService } from './video-probe.service'
import { VideoStreamService } from './video-stream.service'
import { EmbeddedSubtitleService } from './subtitles/embedded-subtitles.service'

@Module({
  imports: [
    TypeOrmModule.forFeature([File, Video, VideoStream, VideoChapter, VideoMetadata]),
  ],
  exports: [
    TypeOrmModule,
    VideoProbeService,
    VideoStreamService,
    EmbeddedSubtitleService,
  ],
  providers: [VideoProbeService, VideoStreamService, EmbeddedSubtitleService],
  controllers: [],
})
export class VideoModule {}
