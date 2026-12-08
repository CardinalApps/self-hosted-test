import { Module } from '@nestjs/common'

import { UptimeController } from './uptime.controller'
import { UptimeCloudService } from './uptime-cloud.service'
import { UptimeService } from './uptime.service'
import { UptimeTokenRefresher } from './uptime-token-refresher'

import { DatabaseModule } from '../database/database.module'
import { EventModule } from '../event/event.module'
import { SettingsModule } from '../settings/settings.module'

@Module({
  imports: [
    DatabaseModule,
    EventModule,
    SettingsModule,
  ],
  exports: [UptimeService],
  providers: [
    UptimeService,
    UptimeCloudService,
    UptimeTokenRefresher,
  ],
  controllers: [UptimeController],
})
export class UptimeModule {}
