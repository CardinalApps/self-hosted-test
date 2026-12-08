import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'

import { PersonalAccessTokenController } from './personal-access-token.controller'
import { PersonalAccessTokenService } from './personal-access-token.service'
import { PatAlertService } from './pat-alert.service'
import { PersonalAccessToken } from './personal-access-token.entity'

import { UserModule } from '../user.module'
import { DatabaseModule } from '../../database/database.module'
import { SettingsModule } from '../../settings/settings.module'

@Module({
  imports: [
    TypeOrmModule.forFeature([PersonalAccessToken]),
    UserModule,
    DatabaseModule,
    SettingsModule,
  ],
  exports: [
    TypeOrmModule,
    PersonalAccessTokenService,
  ],
  providers: [PersonalAccessTokenService, PatAlertService],
  controllers: [PersonalAccessTokenController],
})
export class PersonalAccessTokenModule {}
