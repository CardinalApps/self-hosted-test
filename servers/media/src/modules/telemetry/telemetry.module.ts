import { Module } from '@nestjs/common'
import { APP_INTERCEPTOR } from '@nestjs/core'
import { TypeOrmModule } from '@nestjs/typeorm'

import { TelemetryController } from './telemetry.controller'
import { TelemetryService } from './telemetry.service'
import { TelemetrySenderService } from './telemetry-sender.service'
import { TelemetryFactsService } from './telemetry-facts.service'
import { TelemetryTimingInterceptor } from './telemetry-timing.interceptor'

import { DatabaseModule } from '../database/database.module'
import { EventModule } from '../event/event.module'
import { SettingsModule } from '../settings/settings.module'
import { User } from '../user/user.entity'

/**
 * Collects anonymous usage data, receives events from the client apps, and is
 * the Media Server's single point of egress for all of it.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([User]),
    DatabaseModule,
    EventModule,
    SettingsModule,
  ],
  controllers: [TelemetryController],
  providers: [
    TelemetryService,
    TelemetrySenderService,
    TelemetryFactsService,
    // Registered here rather than in AppModule so the whole feature is one import
    {
      provide: APP_INTERCEPTOR,
      useClass: TelemetryTimingInterceptor,
    },
  ],
  exports: [TelemetryService],
})
export class TelemetryModule {}
