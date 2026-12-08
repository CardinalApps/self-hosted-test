import { createListenerMiddleware } from '@reduxjs/toolkit'

import { notificationsApi } from '../apis/notifications'

const sseNotificationCreatedMiddleware = createListenerMiddleware()

/**
 * The server creates notifications on its own schedule. The event carries no
 * state worth keeping - the table is the source of truth - so refetch instead.
 */
sseNotificationCreatedMiddleware.startListening({
  predicate: (action) => {
    return action.type === 'sse/notification.created'
  },
  effect: async (action, listenerApi) => {
    listenerApi.dispatch(notificationsApi.util.invalidateTags(['Notifications.List']))
  },
})

export default sseNotificationCreatedMiddleware
