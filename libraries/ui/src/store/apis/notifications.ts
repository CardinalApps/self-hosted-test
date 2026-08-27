import queryParams from '../../lib/net/queryParams'

import { CommonOrderParams, PaginationParams } from '../types/api'
import { baseMediaServerApi } from './baseMediaServerApi'

export type NotificationTypeName = 'update_available'

/**
 * The wire shape. The server stores no rendered text: the client builds the
 * string it shows from the type and the params.
 */
export type RawNotification = {
  notificationId: string,
  type: NotificationTypeName,
  dedupKey: string,
  params: Record<string, unknown> | null,
  body: string | null,
  readAt: string | null,
  createdAt: string,
  updatedAt: string,
}

export type NotificationView = {
  notificationId: string,
  type: NotificationTypeName,
  params: Record<string, unknown> | null,
  body: string | null,
  read: boolean,
  readAt: string | null,
  createdAt: string,
}

const toView = (notification: RawNotification): NotificationView => ({
  notificationId: notification.notificationId,
  type: notification.type,
  params: notification.params ?? null,
  body: notification.body ?? null,
  read: !!notification.readAt,
  readAt: notification.readAt ?? null,
  createdAt: notification.createdAt,
})

export const notificationsApi = baseMediaServerApi
  .enhanceEndpoints({
    addTagTypes: ['Notifications.List'],
  })
  .injectEndpoints({
    endpoints: (builder) => ({
      getNotifications: builder.query<
        [NotificationView[], number],
        PaginationParams & {
          order?: CommonOrderParams,
          sort?: 'createdAt' | 'readAt',
          unreadOnly?: boolean,
        }
      >({
        query: ({ take, skip, order, sort, unreadOnly } = {}) => {
          return queryParams('/notifications', {
            ...(take && { take }),
            ...(skip && { skip }),
            ...(order && { order }),
            ...(sort && { sort }),
            ...(typeof unreadOnly === 'boolean' && { unreadOnly }),
          })
        },
        transformResponse: ([notifications, count]: [RawNotification[], number]): [NotificationView[], number] => {
          return [notifications.map(toView), count]
        },
        providesTags: ['Notifications.List'],
      }),

      markNotificationRead: builder.mutation<
        NotificationView,
        {
          notificationId: string,
          read: boolean,
        }
      >({
        query: ({ notificationId, read }) => ({
          url: `/notifications/${notificationId}`,
          method: 'PATCH',
          body: { read },
        }),
        transformResponse: (notification: RawNotification): NotificationView => toView(notification),
        invalidatesTags: ['Notifications.List'],
      }),

      markAllNotificationsRead: builder.mutation<void, void>({
        query: () => ({
          url: '/notifications/read-all',
          method: 'POST',
        }),
        invalidatesTags: ['Notifications.List'],
      }),
    }),
  })

export const {
  useGetNotificationsQuery,
  useMarkNotificationReadMutation,
  useMarkAllNotificationsReadMutation,
} = notificationsApi
