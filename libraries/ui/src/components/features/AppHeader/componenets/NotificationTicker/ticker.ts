import { CardinalApp } from '../../../../../lib/env/cardinal'
import { AdminRoutes } from '../../../../../lib/net/router'
import type { NotificationTypeName, NotificationView } from '../../../../../store/apis/notifications'
import type { Languages } from '../../../../../types/i18n'

import i18n from './i18n'

/** How long a notification's text holds in the header before it exits. */
export const TICKER_HOLD_MS = 8000

/** How many dots are drawn before the rest become a count. */
export const MAX_VISIBLE_DOTS = 3

/** How far a notification travels in and out, as a share of its own height. */
export const TICKER_TRAVEL = '110%'

/** Row height the drawer's virtualizer measures with. Mirrors --notification-drawer-row-height. */
export const DRAWER_ROW_HEIGHT = 48

/** Rows kept mounted above and below the drawer's viewport. */
export const DRAWER_ROW_OVERSCAN = 8

/*
  The dots and the arrivals come off the unread list; the drawer fetches the whole
  history separately, and only once it is opened.
*/
export const TICKER_QUERY_ARGS = {
  take: 50,
  order: 'ASC' as const,
  sort: 'createdAt' as const,
  unreadOnly: true,
}

export const DRAWER_QUERY_ARGS = {
  take: 100,
  order: 'DESC' as const,
  sort: 'createdAt' as const,
}

/*
  --easing-bounce from themes.css, at 1.5x --transition-speed-med. Framer Motion
  animates in JS, so the tokens have to be repeated here as numbers.

  The in and out curves mirror each other around the hold position: decelerate
  into the middle, accelerate away from it, so the text lingers where it's read.
*/
export const TICKER_TRANSITION = {
  duration: 0.34,
  ease: [0.1, 1, 0.14, 1] as [number, number, number, number],
}
export const TICKER_EXIT_TRANSITION = {
  duration: 0.34,
  ease: [0.88, 0, 0.92, 0] as [number, number, number, number],
}

export type NotificationDestination = {
  app: CardinalApp,
  path: string,
}

export type NotificationText = {
  title: string,
  body?: string,
}

type TickerMotionProps = {
  initial?: { y: string, opacity: number },
  animate?: { y: number, opacity: number },
  exit?: { y: string, opacity: number, transition?: typeof TICKER_EXIT_TRANSITION },
  transition?: typeof TICKER_TRANSITION,
}

const DESTINATIONS: Record<NotificationTypeName, NotificationDestination> = {
  update_available: { app: CardinalApp.ADMIN, path: AdminRoutes.root },
}

const byOldestFirst = (a: NotificationView, b: NotificationView) =>
  new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()

/**
 * The unread notifications, in the order they arrived.
 */
export const unreadNotifications = (notifications?: NotificationView[]): NotificationView[] => {
  return (notifications ?? [])
    .filter((notification) => !notification.read)
    .sort(byOldestFirst)
}

/**
 * Everything the drawer lists, newest first. Read notifications stay in the
 * list; only the dots are about what is unread.
 */
export const drawerNotifications = (notifications?: NotificationView[]): NotificationView[] => {
  return [...(notifications ?? [])].sort((a, b) => byOldestFirst(b, a))
}

/**
 * How the unread count is drawn: a dot each, then a count for the rest.
 */
export const visibleDots = (unreadCount: number, max: number = MAX_VISIBLE_DOTS) => {
  const count = Math.max(0, unreadCount)

  return {
    dots: Math.min(count, max),
    overflow: Math.max(0, count - max),
  }
}

/**
 * The notifications whose text has not run yet, oldest first. A notification's
 * text plays once and never again, so this is what the ticker still owes.
 */
export const pendingArrivals = (unread: NotificationView[], shownIds: string[]): string[] => {
  const shown = new Set(shownIds)

  return unreadNotifications(unread)
    .map((notification) => notification.notificationId)
    .filter((notificationId) => !shown.has(notificationId))
}

/**
 * Where clicking a notification takes the user. Undefined for a type this
 * client has no route for, which is possible against a newer server.
 */
export const notificationDestination = (type: NotificationTypeName): NotificationDestination | undefined => {
  return DESTINATIONS[type]
}

const fill = (template: string, params: Record<string, unknown> | null): string => {
  return Object.entries(params ?? {}).reduce(
    (text, [key, value]) => text.replaceAll(`{${key}}`, String(value)),
    template,
  )
}

/**
 * Builds the user-facing string from the type and params. A type without copy,
 * or params that don't satisfy the copy, falls back to a generic line rather
 * than leaking the wire format into the header.
 */
export const notificationText = (notification: NotificationView, lang: Languages): NotificationText => {
  const template = i18n[`notification.${notification.type}.title`]?.[lang]
  const title = template ? fill(template, notification.params) : ''

  return {
    title: title && !title.includes('{') ? title : i18n['notification.unknown.title'][lang],
    body: notification.body ?? undefined,
  }
}

/**
 * Clicking is the only thing that marks a notification read; being displayed
 * does not.
 */
export const activateNotification = (
  notification: NotificationView,
  markRead: (args: { notificationId: string, read: boolean }) => unknown,
) => {
  if (notification.read) {
    return
  }

  markRead({ notificationId: notification.notificationId, read: true })
}

/**
 * The slide-in/slide-out, or nothing at all when the user asked for less
 * motion. The screenshot suite runs with reduced motion, so the static branch
 * is what it captures.
 */
export const tickerMotionProps = (reducedMotion: boolean): TickerMotionProps => {
  if (reducedMotion) {
    return {}
  }

  return {
    initial: { y: TICKER_TRAVEL, opacity: 0 },
    animate: { y: 0, opacity: 1 },
    exit: { y: `-${TICKER_TRAVEL}`, opacity: 0, transition: TICKER_EXIT_TRANSITION },
    transition: TICKER_TRANSITION,
  }
}
