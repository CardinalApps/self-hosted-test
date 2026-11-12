import { join } from 'path'

import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common'
//import { APP_INTERCEPTOR } from '@nestjs/core'
import { ConfigModule } from '@nestjs/config'
import { TypeOrmModule } from '@nestjs/typeorm'
import { ScheduleModule } from '@nestjs/schedule'
import { ServeStaticModule } from '@nestjs/serve-static'

import { AppController } from './app.controller'
import { AppService } from './app.service'
import { DevController } from './dev.controller'

import { AuthModule } from '../auth/auth.module'
import { DatabaseModule } from '../database/database.module'
import { createDataSource } from '../database/data-source-factory'
import { buildDataSourceOptions } from '../database/data-source-options'
import { EventModule } from '../event/event.module'
import { SettingsModule } from '../settings/settings.module'
import { UserModule } from '../user/user.module'
import { IndexingModule } from '../indexing/indexing.module'
import { MusicArtistModule } from '../music-artist/music-artist.module'
import { MusicReleaseModule } from '../music-release/music-release.module'
import { MusicTrackModule } from '../music-track/music-track.module'
import { MusicGenreModule } from '../music-genres/music-genre.module'
import { PhotoModule } from '../photo/photo.module'
import { VideoModule } from '../video/video.module'
import { MovieModule } from '../movie/movie.module'
import { TvModule } from '../tv/tv.module'
import { CinemaModule } from '../cinema/cinema.module'
import { CinemaHistoryModule } from '../cinema-history/cinema-history.module'
import { CinemaMatchModule } from '../cinema-match/cinema-match.module'
import { PhotoAlbumModule } from '../photo-album/photo-album.module'
import { ThumbnailModule } from '../thumbnail/thumbnail.module'
import { JobModule } from '../job/job.module'
import { BackupModule } from '../backup/backup.module'
import { RBACModule } from '../rbac/rbac.module'
import { LibraryModule } from '../library/library.module'
import { MusicHistoryModule } from '../music-history/music-history.module'
import { RatingModule } from '../rating/rating.module'
import { NotificationModule } from '../notification/notification.module'
import { InvitationModule } from '../invitation/invitation.module'
import { PersonalAccessTokenModule } from '../user/pat/personal-access-token.module'
import { ClaimModule } from '../claim/claim.module'
import { ConnectSDKModule } from '../remote-access/connect/connect-sdk.module'
import { CorsModule } from '../cors/cors.module'
import { HttpsModule } from '../remote-access/https/https.module'
import { MuxModule } from '../remote-access/mux/mux.module'
import { PingModule } from '../remote-access/ping/ping.module'
import { RelayModule } from '../remote-access/relay/relay.module'
import { PortMapperModule } from '../remote-access/port-mapper/port-mapper.module'
import { PlaybackQueueModule } from '../playback-queue/playback-queue.module'
import { PopularityModule } from '../popularity/popularity.module'
import { RecommendationModule } from '../recommendation/recommendation.module'
import { TelemetryModule } from '../telemetry/telemetry.module'
import { TranscodingModule } from '../transcoding/transcoding.module'
import { UptimeModule } from '../uptime/uptime.module'
import { CatalogModule } from '../catalog/catalog.module'
import { ProviderArtworkModule } from '../provider-artwork/provider-artwork.module'
import { WaveformModule } from '../waveform/waveform.module'

import { HTTPLoggerMiddleware } from '../../middleware/HTTPLogger.middleware'
import { RevokeDisabledUserSessions } from '../../middleware/RevokeDisabledUserSessions.middleware'
import { AttachOriginApp } from '../../middleware/AttachOriginApp.middleware'
import { AttachLocalUserToRequest } from '../../middleware/AttachLocalUser.middleware'
import { AttachCloudUserToRequest } from '../../middleware/AttachCloudUser.middleware'
import { UserActivity } from '../../middleware/UserActivity.middleware'
import { MaybeTriggerClaim } from '../../middleware/MaybeTriggerClaim'
import { SendPopularityBatch } from '../../middleware/SendPopularityBatch.middleware'

//import { ExampleInterceptor } from '../../interceptors/example.interceptor'

//import { LogLevel } from '../../utils/logging'

import { Mode, getCurrentMode } from '../../utils/env'

@Module({
  imports: [
    ConfigModule.forRoot(),
    TypeOrmModule.forRootAsync({
      useFactory: () => ({ ...buildDataSourceOptions(), retryAttempts: 3 }),
      dataSourceFactory: createDataSource,
    }),
    ScheduleModule.forRoot(),
    // Initialize modules
    AuthModule,
    DatabaseModule,
    EventModule,
    SettingsModule,
    UserModule,
    IndexingModule,
    MusicArtistModule,
    MusicReleaseModule,
    MusicTrackModule,
    MusicGenreModule,
    PhotoModule,
    VideoModule,
    MovieModule,
    TvModule,
    CinemaModule,
    CinemaHistoryModule,
    CinemaMatchModule,
    PhotoAlbumModule,
    ThumbnailModule,
    JobModule,
    BackupModule,
    RBACModule,
    LibraryModule,
    MusicHistoryModule,
    RatingModule,
    NotificationModule,
    InvitationModule,
    PersonalAccessTokenModule,
    PlaybackQueueModule,
    PopularityModule,
    RecommendationModule,
    TelemetryModule,
    ClaimModule,
    PortMapperModule,
    ConnectSDKModule,
    CorsModule,
    MuxModule,
    HttpsModule,
    RelayModule,
    PingModule,
    TranscodingModule,
    UptimeModule,
    CatalogModule,
    ProviderArtworkModule,
    WaveformModule,
    // Serve static SPAs, for static files like images use "useStaticAssets" in main.js
    ...(getCurrentMode() !== Mode.DEVELOPMENT ? [
      ServeStaticModule.forRoot({
        rootPath: join(__dirname, '..', '..', '..', 'public'),
        serveRoot: '/',
      }),
      ServeStaticModule.forRoot({
        rootPath: join(__dirname, '..', '..', '..', 'public', 'admin'),
        serveRoot: '/admin',
      }),
      ServeStaticModule.forRoot({
        rootPath: join(__dirname, '..', '..', '..', 'public', 'photos'),
        serveRoot: '/photos',
      }),
      ServeStaticModule.forRoot({
        rootPath: join(__dirname, '..', '..', '..', 'public', 'music'),
        serveRoot: '/music',
      }),
      ServeStaticModule.forRoot({
        rootPath: join(__dirname, '..', '..', '..', 'public', 'cinema'),
        serveRoot: '/cinema',
      }),
    ] : []),
  ],
  controllers: [AppController, DevController],
  providers: [
    AppService,
    // Interceptors
    // {
    //   provide: APP_INTERCEPTOR,
    //   useClass: ExampleInterceptor,
    // }
  ],
})
export class AppModule implements NestModule {
  // Order matters here
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(HTTPLoggerMiddleware).forRoutes('*')
    consumer.apply(AttachOriginApp).forRoutes('*')
    consumer.apply(AttachLocalUserToRequest).forRoutes('*')
    consumer.apply(AttachCloudUserToRequest).forRoutes('*')
    consumer.apply(RevokeDisabledUserSessions).forRoutes('*')
    consumer.apply(UserActivity).forRoutes('*')
    consumer.apply(MaybeTriggerClaim).forRoutes('*')
    consumer.apply(SendPopularityBatch).forRoutes('*')
  }
}
