export const NotificationType = {
  UPDATE_AVAILABLE: 'update_available',
} as const

export type NotificationType = typeof NotificationType[keyof typeof NotificationType]

/**
 * Structured data for the client to render the notification with. The server
 * never stores rendered text; clients build the string from the type and these
 * params so that the same row reads correctly in every language.
 */
export type NotificationParams = Record<string, unknown>
