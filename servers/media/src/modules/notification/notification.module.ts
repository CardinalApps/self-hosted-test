import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'

import { NotificationController } from './notification.controller'
import { NotificationService } from './notification.service'
import { Notification } from './notification.entity'

import { EventModule } from '../event/event.module'
import { UserModule } from '../user/user.module'

@Module({
  imports: [
    TypeOrmModule.forFeature([Notification]),
    EventModule,
    UserModule,
  ],
  exports: [TypeOrmModule, NotificationService],
  providers: [NotificationService],
  controllers: [NotificationController],
})
export class NotificationModule {}
