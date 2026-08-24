import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'

import { BackupConfig } from './entities/backup-config.entity'
import { BackupRecord } from './entities/backup-record.entity'
import { BackupController } from './backup.controller'
import { BackupService } from './backup.service'
import { BackupsCloudService } from './backups-cloud.service'
import { BackupsTokenRefresher } from './backups-token-refresher'
import { RestorePassphraseStore } from './restore-passphrase.store'

import { DatabaseModule } from '../database/database.module'
import { JobModule } from '../job/job.module'

@Module({
  imports: [
    TypeOrmModule.forFeature([BackupConfig, BackupRecord]),
    DatabaseModule,
    JobModule,
  ],
  exports: [
    TypeOrmModule,
    BackupService,
    BackupsCloudService,
    BackupsTokenRefresher,
    RestorePassphraseStore,
  ],
  providers: [
    BackupService,
    BackupsCloudService,
    BackupsTokenRefresher,
    RestorePassphraseStore,
  ],
  controllers: [BackupController],
})
export class BackupModule {}
