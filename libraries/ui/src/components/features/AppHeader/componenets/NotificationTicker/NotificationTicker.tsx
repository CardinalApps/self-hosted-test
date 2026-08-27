import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'

import { useAppSelector } from '../../../../../hooks/useAppSelector'
import useHasCapability from '../../../../../hooks/useHasCapability'

import { settingsSelectors } from '../../../../../store/slices/settings'
import { useGetNotificationsQuery } from '../../../../../store/apis/notifications'

import type { Languages } from '../../../../../types/i18n'

import NotificationLink from './NotificationLink'
import NotificationDrawer from './NotificationDrawer'
import i18n from './i18n'
import {
  notificationText,
  pendingArrivals,
  unreadNotifications,
  tickerMotionProps,
  visibleDots,
  TICKER_HOLD_MS,
  TICKER_QUERY_ARGS,
} from './ticker'

import './NotificationTicker.css'

/**
 * A notification announces itself once: its text rises into the header, holds,
 * and leaves out the top, after which only a dot remains. Dots stand for the
 * unread notifications and open the drawer.
 */
const NotificationTicker = () => {
  const { lang } = useAppSelector(settingsSelectors.current)
  const userCanReadNotifications = useHasCapability('Notifications.Read')

  const [announcedIds, setAnnouncedIds] = useState<string[]>([])
  const [waiting, setWaiting] = useState<string[]>([])
  const [announcingId, setAnnouncingId] = useState<string | null>(null)
  const [drawerIsOpen, setDrawerIsOpen] = useState(false)
  const [reducedMotion, setReducedMotion] = useState(false)

  const { data: notificationsResponse } = useGetNotificationsQuery(
    TICKER_QUERY_ARGS,
    { skip: !userCanReadNotifications },
  )
  const [notifications, unreadCount] = notificationsResponse || [[], 0]

  const unread = unreadNotifications(notifications)
  const arrivals = pendingArrivals(unread, announcedIds)
  const announcing = unread.find((notification) => notification.notificationId === announcingId)
  const announcingText = announcing ? notificationText(announcing, lang as Languages) : undefined
  const { dots, overflow } = visibleDots(unreadCount)

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReducedMotion(query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])

  // Everything that arrived gets in line, oldest first, and is never queued again
  useEffect(() => {
    if (!arrivals.length) {
      return
    }
    setAnnouncedIds((announced) => [...announced, ...arrivals])
    setWaiting((queue) => [...queue, ...arrivals.filter((id) => !queue.includes(id))])
  }, [arrivals.join(',')])

  useEffect(() => {
    if (announcingId || !waiting.length) {
      return
    }
    setAnnouncingId(waiting[0])
    setWaiting((queue) => queue.slice(1))
  }, [announcingId, waiting])

  useEffect(() => {
    if (!announcingId) {
      return
    }
    const timer = setTimeout(() => setAnnouncingId(null), TICKER_HOLD_MS)
    return () => clearTimeout(timer)
  }, [announcingId])

  if (!userCanReadNotifications || (!unreadCount && !announcing && !drawerIsOpen)) {
    return null
  }

  return (
    <div className="notification-ticker">
      <div className="notification-ticker-viewport">
        <AnimatePresence mode="wait">
          {!!announcing && !!announcingText && (
            <motion.div
              key={announcing.notificationId}
              className="notification-ticker-item"
              {...tickerMotionProps(reducedMotion)}
            >
              <NotificationLink notification={announcing}>
                <span className="title">{announcingText.title}</span>
                {!!announcingText.body && <span className="body">{announcingText.body}</span>}
              </NotificationLink>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {!!unreadCount &&
        <button
          type="button"
          className="notification-ticker-dots"
          title={i18n['notification-ticker.open'][lang]}
          aria-label={i18n['notification-ticker.open'][lang]}
          onClick={() => setDrawerIsOpen(true)}
        >
          {Array.from({ length: dots }, (_, dot) => <span key={dot} className="indicator-dot" />)}
          {!!overflow && <span className="dot-overflow">+{overflow}</span>}
        </button>
      }

      {!!drawerIsOpen && <NotificationDrawer onClose={() => setDrawerIsOpen(false)} />}
    </div>
  )
}

export default NotificationTicker
