import { Module, forwardRef } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'

import { JobController } from './job.controller'

import { JobService } from './job.service'
import { JobQueueService } from './job-queue.service'
import { JobTaskQueueService } from './job-task-queue.service'

import { AlbumArtThumbnailsJobService } from './jobs/album-art-thumbnails.service'
import { PhotoThumbnailsJobService } from './jobs/photo-thumbnails.service'
import { PhotoVariationsJobService } from './jobs/photo-variations.service'
import { GenerateWaveformsJobService } from './jobs/generate-waveforms.service'
import { CloudBackupJobService } from './jobs/cloud-backup.service'
import { CloudRestoreJobService } from './jobs/cloud-restore.service'
import { CinemaArtworkThumbnailsJobService } from './jobs/cinema-artwork-thumbnails.service'
import { CinemaProviderArtworkJobService } from './jobs/cinema-provider-artwork.service'
import { VideoProbeJobService } from './jobs/video-probe.service'

import { Job } from './job.entity'
import { JobTask } from './job-task.entity'

import { EventModule } from '../event/event.module'
import { DatabaseModule } from '../database/database.module'
import { IndexingModule } from '../indexing/indexing.module'
import { UserModule } from '../user/user.module'
import { PhotoModule } from '../photo/photo.module'
import { ThumbnailModule } from '../thumbnail/thumbnail.module'
import { MusicReleaseModule } from '../music-release/music-release.module'
import { MusicTrackModule } from '../music-track/music-track.module'
import { WaveformModule } from '../waveform/waveform.module'
import { LibraryModule } from '../library/library.module'
import { BackupModule } from '../backup/backup.module'
import { SettingsModule } from '../settings/settings.module'
import { VideoModule } from '../video/video.module'
import { CinemaModule } from '../cinema/cinema.module'
import { MovieModule } from '../movie/movie.module'
import { TvModule } from '../tv/tv.module'
import { CatalogModule } from '../catalog/catalog.module'
import { ProviderArtworkModule } from '../provider-artwork/provider-artwork.module'

@Module({
  imports: [
    TypeOrmModule.forFeature([Job, JobTask]),
    EventModule,
    IndexingModule,
    UserModule,
    PhotoModule,
    ThumbnailModule,
    DatabaseModule,
    MusicReleaseModule,
    MusicTrackModule,
    WaveformModule,
    LibraryModule,
    SettingsModule,
    VideoModule,
    CinemaModule,
    MovieModule,
    TvModule,
    CatalogModule,
    ProviderArtworkModule,
    forwardRef(() => BackupModule),
  ],
  exports: [
    TypeOrmModule,
    JobService,
    JobQueueService,
    JobTaskQueueService,
    AlbumArtThumbnailsJobService,
    PhotoVariationsJobService,
    PhotoThumbnailsJobService,
    GenerateWaveformsJobService,
    CloudBackupJobService,
    CloudRestoreJobService,
    CinemaArtworkThumbnailsJobService,
    CinemaProviderArtworkJobService,
    VideoProbeJobService,
  ],
  providers: [
    JobService,
    JobQueueService,
    JobTaskQueueService,
    AlbumArtThumbnailsJobService,
    PhotoVariationsJobService,
    PhotoThumbnailsJobService,
    GenerateWaveformsJobService,
    CloudBackupJobService,
    CloudRestoreJobService,
    CinemaArtworkThumbnailsJobService,
    CinemaProviderArtworkJobService,
    VideoProbeJobService,
  ],
  controllers: [
    JobController,
  ],
})
export class JobModule {}
