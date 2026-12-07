import { useEffect, useRef, useState } from 'react'
import { useSelector } from 'react-redux'
import { Button } from '@cardinalapps/branding/button'
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@cardinalapps/branding/popover'
import { useToast } from '@cardinalapps/branding/toast'

import { activateNotification, notificationDestination, notificationText, unreadNotifications, drawerNotifications, DRAWER_QUERY_ARGS, TICKER_QUERY_ARGS } from '../../../../components/features/AppHeader/componenets/NotificationTicker/ticker'
import useContextAwareLink from '../../../../hooks/useContextAwareLink'
import useMediaServerConnection from '../../../../hooks/useMediaServerConnection'
import useHasCapability from '../../../../hooks/useHasCapability'
import { useStrings } from '../../../../hooks/useStrings'
import { CardinalApp } from '../../../../lib/env/cardinal'
import { getOtherAppUrl } from '../../../../lib/net/otherAppUrl'
import { formatTimeAgo } from '../../../../lib/formatting/time'
import { useGetNotificationsQuery, useMarkAllNotificationsReadMutation, useMarkNotificationReadMutation } from '../../../../store/apis/notifications'
import type { NotificationView } from '../../../../store/apis/notifications'
import { appSelectors } from '../../../../store/slices/app'
import { settingsSelectors } from '../../../../store/slices/settings'
import type { Languages } from '../../../../types/i18n'

import { BellIcon } from '../../Glyphs'
import { focusRing } from '../../Layout'
import { HeaderButton } from './HeaderButton'
import strings from './i18n'

// Where a notification points, and marking it read when it's followed.
const useNotificationLink = (notification: NotificationView) => {
  const [markRead] = useMarkNotificationReadMutation()
  const destination = notificationDestination(notification.type)
  const link = useContextAwareLink(destination?.app ?? CardinalApp.ADMIN, destination?.path ?? '/')

  return { href: link.path, activate: () => activateNotification(notification, markRead) }
}

const Row = ({ notification, lang, newTab }: { notification: NotificationView, lang: Languages, newTab: boolean }) => {
  const text = notificationText(notification, lang)
  const { href, activate } = useNotificationLink(notification)
  const content = (
    <>
      <span className={`flex min-w-0 flex-col ${notification.read ? 'text-text-soft' : 'text-text'}`}>
        <span className="truncate type-body-s font-semibold">{text.title}</span>
        {text.body && <span className="truncate type-body-s text-text-soft">{text.body}</span>}
      </span>
      <span className="shrink-0 type-body-s text-text-soft tabular-nums">{formatTimeAgo(notification.createdAt, lang, 'exact')}</span>
    </>
  )
  const className = `flex items-start justify-between gap-s py-xs no-underline ${focusRing}`

  return (
    <li data-testid="header-notification" data-read={notification.read || undefined}>
      {href
        ? <a href={href} target={newTab ? '_blank' : undefined} onClick={activate} className={`${className} hover:bg-surface-hover`}>{content}</a>
        : <button type="button" onClick={activate} className={`${className} w-full cursor-pointer border-0 bg-transparent p-0 text-start`}>{content}</button>}
    </li>
  )
}

// The whole history, read ones too, newest first; fetched only while it's open.
const History = ({ lang, newTab }: { lang: Languages, newTab: boolean }) => {
  const t = useStrings(strings)
  const { data } = useGetNotificationsQuery(DRAWER_QUERY_ARGS)
  const [markAllRead, marking] = useMarkAllNotificationsReadMutation()
  const rows = drawerNotifications(data?.[0])

  if (!rows.length) {
    return <p className="m-0 type-body-s text-text-soft">{t('header.notifications.empty')}</p>
  }

  return (
    <>
      <ul className="m-0 flex max-h-[min(60dvh,24rem)] w-full list-none flex-col overflow-y-auto p-0">
        {rows.map((notification) => <Row key={notification.notificationId} notification={notification} lang={lang} newTab={newTab} />)}
      </ul>
      <Button
        intent="ghost"
        size="sm"
        disabled={!rows.some((notification) => !notification.read) || marking.isLoading}
        onClick={() => { void markAllRead() }}
        data-testid="header-notifications-mark-all"
      >
        {t('header.notifications.mark-all-read')}
      </Button>
    </>
  )
}

/*
  A new notification, once, as a toast: the legacy header's ticker line. Open goes where it points
  and marks it read, as following the line did.
*/
const useArrivals = (unread: NotificationView[], lang: Languages, newTab: boolean) => {
  const toast = useToast()
  const t = useStrings(strings)
  const shown = useRef(new Set<string>())
  const [markRead] = useMarkNotificationReadMutation()
  const currentApp = useSelector(appSelectors.app)
  const connection = useMediaServerConnection()

  useEffect(() => {
    unread.forEach((notification) => {
      if (shown.current.has(notification.notificationId)) {
        return
      }
      shown.current.add(notification.notificationId)
      const text = notificationText(notification, lang)
      const destination = notificationDestination(notification.type)
      const href = destination
        ? destination.app === currentApp ? destination.path : getOtherAppUrl(destination.app, destination.path, connection)
        : null
      toast.add({
        id: `notification-${notification.notificationId}`,
        tone: 'info',
        title: text.title,
        ...(text.body ? { body: text.body } : {}),
        ...(href
          ? {
            action: {
              label: t('header.notifications.open'),
              onClick: () => {
                activateNotification(notification, markRead)
                if (newTab) {
                  window.open(href, '_blank')
                } else {
                  window.location.assign(href)
                }
              },
            },
          }
          : {}),
      })
    })
  }, [unread.map((notification) => notification.notificationId).join(',')])
}

/*
  The header's notifications: a bell, shown while some are unread, that opens the history. Once
  open it stays until it's closed, though the last unread one is read in it. Each one that arrives
  shows once as a toast. `className` goes on the bell, for a header whose controls are shaped
  differently.
*/
export const NotificationsButton = ({ className = '' }: { className?: string }) => {
  const t = useStrings(strings)
  const [open, setOpen] = useState(false)
  const canRead = useHasCapability('Notifications.Read')
  const { lang, open_apps_in_new_tab: newTab } = useSelector(settingsSelectors.current) as { lang: Languages, open_apps_in_new_tab?: boolean }
  const { data } = useGetNotificationsQuery(TICKER_QUERY_ARGS, { skip: !canRead })
  const [notifications, unreadCount] = data ?? [[], 0]
  const unread = unreadNotifications(notifications)
  useArrivals(unread, lang, Boolean(newTab))

  if (!canRead || (!unreadCount && !open)) {
    return null
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={<HeaderButton icon={BellIcon} label={t('header.notifications.unread', { count: unreadCount })} marked={unreadCount > 0} className={className} data-unread={unreadCount} data-testid="header-notifications" />} />
      <PopoverContent align="end" data-testid="header-notifications-popover" className="w-[min(calc(100vw-2*var(--cb-space-s)),22rem)] max-w-none">
        <PopoverTitle className="m-0 type-label text-label">{t('header.notifications')}</PopoverTitle>
        <History lang={lang} newTab={Boolean(newTab)} />
      </PopoverContent>
    </Popover>
  )
}
