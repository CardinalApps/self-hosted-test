import { useContext, type CSSProperties, type PropsWithChildren } from 'react'

import { useAppSelector } from '../../../../../hooks/useAppSelector'
import useContextAwareLink from '../../../../../hooks/useContextAwareLink'

import { settingsSelectors } from '../../../../../store/slices/settings'
import { useMarkNotificationReadMutation } from '../../../../../store/apis/notifications'
import type { NotificationView } from '../../../../../store/apis/notifications'

import { CardinalApp } from '../../../../../lib/env/cardinal'
import { RouterContext } from '../../../../../context/router'

import { activateNotification, notificationDestination } from './ticker'

type NotificationLinkProps = {
  notification: NotificationView,
  className?: string,
  style?: CSSProperties,
  onNavigate?: () => void,
}

/**
 * Wraps whatever presents a notification — the ticker's line, a drawer row — in
 * the link to where it points. Clicking is what marks it read.
 */
const NotificationLink = ({
  notification,
  className,
  style,
  onNavigate,
  children,
}: PropsWithChildren<NotificationLinkProps>) => {
  const { Link } = useContext(RouterContext)
  const { open_apps_in_new_tab } = useAppSelector(settingsSelectors.current)
  const [markNotificationRead] = useMarkNotificationReadMutation()

  const destination = notificationDestination(notification.type)

  // Hooks can't be skipped, so a type this client has no route for lands on the app's own root
  const link = useContextAwareLink(destination?.app ?? CardinalApp.ADMIN, destination?.path ?? '/')
  const target = open_apps_in_new_tab ? '_blank' : '_self'

  const onClick = () => {
    activateNotification(notification, markNotificationRead)
    onNavigate?.()
  }

  if (!link.path) {
    // Nothing to link to over a relayed connection; clicking still marks the notification read
    return <span className={className} style={style} onClick={onClick}>{children}</span>
  }

  if (link.internal && Link) {
    return <Link className={className} style={style} to={link.path} target={target} onClick={onClick}>{children}</Link>
  }

  return <a className={className} style={style} href={link.path} target={target} onClick={onClick}>{children}</a>
}

export default NotificationLink
