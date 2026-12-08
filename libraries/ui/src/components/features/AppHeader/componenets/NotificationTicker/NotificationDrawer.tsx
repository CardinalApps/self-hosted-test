import { useRef } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'

import { useAppSelector } from '../../../../../hooks/useAppSelector'
import { settingsSelectors } from '../../../../../store/slices/settings'
import {
  useGetNotificationsQuery,
  useMarkAllNotificationsReadMutation,
} from '../../../../../store/apis/notifications'

import { formatTimeAgo } from '../../../../../lib/formatting/time'
import type { Languages } from '../../../../../types/i18n'

import Drawer from '../../../../layout/Drawer'
import Button from '../../../../interaction/Button'

import NotificationLink from './NotificationLink'
import i18n from './i18n'
import {
  drawerNotifications,
  notificationText,
  DRAWER_QUERY_ARGS,
  DRAWER_ROW_HEIGHT,
  DRAWER_ROW_OVERSCAN,
} from './ticker'

import './NotificationDrawer.css'

type NotificationDrawerProps = {
  onClose: () => void,
}

/**
 * The full notification history, read ones included. Rows are links: following
 * one goes where the notification points and marks it read.
 */
const NotificationDrawer = ({ onClose }: NotificationDrawerProps) => {
  const { lang } = useAppSelector(settingsSelectors.current)
  const scrollRef = useRef<HTMLDivElement>(null)

  const { data: notificationsResponse, isLoading } = useGetNotificationsQuery(DRAWER_QUERY_ARGS)
  const [notifications] = notificationsResponse || []
  const rows = drawerNotifications(notifications)

  const [markAllRead, markAllReadResult] = useMarkAllNotificationsReadMutation()
  const hasUnread = rows.some((notification) => !notification.read)

  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => DRAWER_ROW_HEIGHT,
    overscan: DRAWER_ROW_OVERSCAN,
  })

  return (
    <Drawer
      className="notification-drawer"
      width="l"
      title={i18n['notification-ticker.title'][lang]}
      loading={isLoading}
      onClose={onClose}
    >
      {!rows.length
        ? <p className="notification-table-empty">{i18n['notifications.empty'][lang]}</p>
        : (
          <>
            <div className="notification-drawer-actions">
              <Button
                textual
                disabled={!hasUnread || markAllReadResult.isLoading}
                animation={markAllReadResult.isLoading ? 'loading' : undefined}
                onClick={() => markAllRead()}
              >
                {i18n['notifications.mark-all-read'][lang]}
              </Button>
            </div>

            <div className="notification-table">
              {/* The rows are links whose own text carries every column, so the strip is decoration */}
              <div className="notification-table-head" aria-hidden="true">
                <span>{i18n['notifications.column.text'][lang]}</span>
                <span>{i18n['notifications.column.time'][lang]}</span>
                <span>{i18n['notifications.column.state'][lang]}</span>
              </div>
              <div ref={scrollRef} className="notification-table-scroller">
                <div className="notification-table-rows" style={{ height: virtualizer.getTotalSize() }}>
                  {virtualizer.getVirtualItems().map((row) => {
                    const notification = rows[row.index]
                    const text = notificationText(notification, lang as Languages)

                    return (
                      <NotificationLink
                        key={notification.notificationId}
                        className="notification-row"
                        style={{ height: row.size, transform: `translateY(${row.start}px)` }}
                        notification={notification}
                        onNavigate={onClose}
                      >
                        <span className="cell text">
                          <span className="title">{text.title}</span>
                          {!!text.body && <span className="body">{text.body}</span>}
                        </span>
                        <span className="cell time">
                          {formatTimeAgo(notification.createdAt, lang, 'exact')}
                        </span>
                        <span className="cell state" data-read={notification.read}>
                          {notification.read
                            ? i18n['notifications.state.read'][lang]
                            : i18n['notifications.state.unread'][lang]
                          }
                        </span>
                      </NotificationLink>
                    )
                  })}
                </div>
              </div>
            </div>
          </>
        )
      }
    </Drawer>
  )
}

export default NotificationDrawer
