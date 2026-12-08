import { NotificationType } from './types'

export enum NotificationEvents {
  // Sent to the owner's clients when a notification row is created for them
  CREATED = 'notification.created',
}

export type NotificationCreatedEventPayload = {
  notificationId: string,
  type: NotificationType,
}
