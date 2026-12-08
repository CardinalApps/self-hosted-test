import {
  Controller,
  Body,
  Get,
  Patch,
  Post,
  Query,
  Param,
} from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'

import { CurrentUser } from '../../decorators/CurrentUser.decorator'
import { StandardEndpoint } from '../../decorators/StandardEndpoint.decorator'

import { Notification } from './notification.entity'
import { NotificationService } from './notification.service'

import { GetNotificationsDto } from './dtos/GetNotifications.dto'
import { UpdateNotificationDto } from './dtos/UpdateNotification.dto'

@ApiTags('Notifications')
@Controller('notifications')
export class NotificationController {
  constructor(private readonly notificationService: NotificationService) {}

  /**
   * Query the current user's notifications.
   */
  @Get()
  @StandardEndpoint({
    summary: 'Query notifications for the currently logged in user.',
    capabilities: ['Notifications.Read'],
  })
  async queryNotifications(
    @CurrentUser() user,
    @Query() query: GetNotificationsDto,
  ): Promise<[Notification[], number]> {
    return await this.notificationService.query(user, query)
  }

  /**
   * Mark all of the current user's notifications read.
   */
  @Post('read-all')
  @StandardEndpoint({
    summary: 'Mark all of the current user\'s notifications read.',
    capabilities: ['Notifications.Update'],
  })
  async markAllRead(
    @CurrentUser() user,
  ): Promise<void> {
    return await this.notificationService.markAllRead(user)
  }

  /**
   * Mark one of the current user's notifications read or unread.
   */
  @Patch(':notificationId')
  @StandardEndpoint({
    summary: 'Mark a notification read or unread.',
    capabilities: ['Notifications.Update'],
    errors: {
      400: [],
    },
  })
  async updateNotification(
    @CurrentUser() user,
    @Param('notificationId') notificationId: string,
    @Body() updateNotificationDto: UpdateNotificationDto,
  ): Promise<Notification> {
    return await this.notificationService.setRead(user, notificationId, updateNotificationDto.read)
  }
}
