import { Module, forwardRef } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'

import { BackupConfig } from './entities/backup-config.entity'
import { BackupRecord } from './entities/backup-record.entity'
import { RestoreItem } from './entities/restore-item.entity'
import { BackupController } from './backup.controller'
import { BackupSchedulerService } from './backup-scheduler.service'
import { BackupService } from './backup.service'
import { BackupsCloudService } from './backups-cloud.service'
import { BackupsTokenRefresher } from './backups-token-refresher'
import { RestorePassphraseStore } from './restore-passphrase.store'
import { BackupManifestBuilder } from './backup-manifest.builder'
import { BackupSessionClient } from './backup-session.client'

import { DatabaseModule } from '../database/database.module'
import { EventModule } from '../event/event.module'
import { JobModule } from '../job/job.module'
import { IndexingModule } from '../indexing/indexing.module'

@Module({
  imports: [
    TypeOrmModule.forFeature([BackupConfig, BackupRecord, RestoreItem]),
    DatabaseModule,
    EventModule,
    IndexingModule,
    forwardRef(() => JobModule),
  ],
  exports: [
    TypeOrmModule,
    BackupService,
    BackupSchedulerService,
    BackupsCloudService,
    BackupsTokenRefresher,
    RestorePassphraseStore,
    BackupManifestBuilder,
    BackupSessionClient,
  ],
  providers: [
    BackupService,
    BackupSchedulerService,
    BackupsCloudService,
    BackupsTokenRefresher,
    RestorePassphraseStore,
    BackupManifestBuilder,
    BackupSessionClient,
  ],
  controllers: [BackupController],
})
export class BackupModule {}
