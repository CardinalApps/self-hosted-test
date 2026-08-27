import { describe, it, expect, vi } from 'vitest'

import {
  activateNotification,
  drawerNotifications,
  pendingArrivals,
  notificationDestination,
  notificationText,
  tickerMotionProps,
  unreadNotifications,
  visibleDots,
  MAX_VISIBLE_DOTS,
} from './ticker'
import type { NotificationView } from '../../../../../store/apis/notifications'
import { CardinalApp } from '../../../../../lib/env/cardinal'

const notification = (overrides: Partial<NotificationView> = {}): NotificationView => ({
  notificationId: 'n1',
  type: 'update_available',
  params: { version: '2.1.0' },
  body: null,
  read: false,
  readAt: null,
  createdAt: '2026-08-01T00:00:00.000Z',
  ...overrides,
})

describe('unreadNotifications', () => {
  it('drops the ones that have been read', () => {
    const queue = unreadNotifications([
      notification({ notificationId: 'a' }),
      notification({ notificationId: 'b', read: true, readAt: '2026-08-02T00:00:00.000Z' }),
    ])

    expect(queue.map((n) => n.notificationId)).toEqual(['a'])
  })

  it('orders arrivals oldest first', () => {
    const queue = unreadNotifications([
      notification({ notificationId: 'newest', createdAt: '2026-08-03T00:00:00.000Z' }),
      notification({ notificationId: 'oldest', createdAt: '2026-08-01T00:00:00.000Z' }),
      notification({ notificationId: 'middle', createdAt: '2026-08-02T00:00:00.000Z' }),
    ])

    expect(queue.map((n) => n.notificationId)).toEqual(['oldest', 'middle', 'newest'])
  })

  it('has nothing to show before the query resolves', () => {
    expect(unreadNotifications()).toEqual([])
    expect(unreadNotifications([])).toEqual([])
  })
})

describe('visibleDots', () => {
  it('shows nothing when everything has been read', () => {
    expect(visibleDots(0)).toEqual({ dots: 0, overflow: 0 })
  })

  it('shows one dot per unread notification up to the cap', () => {
    expect(visibleDots(1)).toEqual({ dots: 1, overflow: 0 })
    expect(visibleDots(2)).toEqual({ dots: 2, overflow: 0 })
    expect(visibleDots(MAX_VISIBLE_DOTS)).toEqual({ dots: MAX_VISIBLE_DOTS, overflow: 0 })
  })

  it('counts the rest off to the side once past the cap', () => {
    expect(visibleDots(4)).toEqual({ dots: 3, overflow: 1 })
    expect(visibleDots(10)).toEqual({ dots: 3, overflow: 7 })
  })

  it('treats a nonsense count as nothing to show', () => {
    expect(visibleDots(-2)).toEqual({ dots: 0, overflow: 0 })
  })
})

describe('pendingArrivals', () => {
  const unread = [
    notification({ notificationId: 'newest', createdAt: '2026-08-03T00:00:00.000Z' }),
    notification({ notificationId: 'oldest', createdAt: '2026-08-01T00:00:00.000Z' }),
    notification({ notificationId: 'middle', createdAt: '2026-08-02T00:00:00.000Z' }),
  ]

  it('queues everything unseen, oldest first', () => {
    expect(pendingArrivals(unread, [])).toEqual(['oldest', 'middle', 'newest'])
  })

  it('never queues a notification whose text has already run', () => {
    expect(pendingArrivals(unread, ['oldest', 'middle'])).toEqual(['newest'])
    expect(pendingArrivals(unread, ['oldest', 'middle', 'newest'])).toEqual([])
  })

  it('ignores read notifications', () => {
    const withRead = [...unread, notification({ notificationId: 'done', read: true, readAt: '2026-08-04T00:00:00.000Z' })]

    expect(pendingArrivals(withRead, [])).not.toContain('done')
  })
})

describe('drawerNotifications', () => {
  it('lists newest first', () => {
    const rows = drawerNotifications([
      notification({ notificationId: 'oldest', createdAt: '2026-08-01T00:00:00.000Z' }),
      notification({ notificationId: 'newest', createdAt: '2026-08-03T00:00:00.000Z' }),
      notification({ notificationId: 'middle', createdAt: '2026-08-02T00:00:00.000Z' }),
    ])

    expect(rows.map((n) => n.notificationId)).toEqual(['newest', 'middle', 'oldest'])
  })

  it('keeps the read ones, unlike the dots', () => {
    const rows = drawerNotifications([
      notification({ notificationId: 'a' }),
      notification({ notificationId: 'b', read: true, readAt: '2026-08-02T00:00:00.000Z' }),
    ])

    expect(rows).toHaveLength(2)
  })

  it('has nothing to list before the query resolves', () => {
    expect(drawerNotifications()).toEqual([])
  })
})

describe('notificationText', () => {
  it('builds the string from the type and its params', () => {
    expect(notificationText(notification(), 'en').title).toBe('Update available: v2.1.0')
  })

  it('carries the body when the server sent one', () => {
    expect(notificationText(notification({ body: 'Restart to finish.' }), 'en').body).toBe('Restart to finish.')
    expect(notificationText(notification(), 'en').body).toBeUndefined()
  })

  it('never renders the raw type for a type it has no copy for', () => {
    const unknown = notificationText(
      notification({ type: 'something_new' as NotificationView['type'], params: null }),
      'en',
    )

    expect(unknown.title).not.toContain('something_new')
    expect(unknown.title).toBeTruthy()
  })

  it('never renders an unfilled placeholder', () => {
    const missingParams = notificationText(notification({ params: null }), 'en')

    expect(missingParams.title).not.toContain('{')
    expect(missingParams.title).toBeTruthy()
  })
})

describe('notificationDestination', () => {
  it('sends an update notification to the admin app', () => {
    expect(notificationDestination('update_available')).toEqual({
      app: CardinalApp.ADMIN,
      path: '/',
    })
  })

  it('has no destination for a type it does not know', () => {
    expect(notificationDestination('something_new' as NotificationView['type'])).toBeUndefined()
  })
})

describe('activateNotification', () => {
  it('marks an unread notification read', () => {
    const markRead = vi.fn()

    activateNotification(notification({ notificationId: 'n7' }), markRead)

    expect(markRead).toHaveBeenCalledWith({ notificationId: 'n7', read: true })
  })

  it('leaves an already read notification alone', () => {
    const markRead = vi.fn()

    activateNotification(notification({ read: true, readAt: '2026-08-02T00:00:00.000Z' }), markRead)

    expect(markRead).not.toHaveBeenCalled()
  })
})

describe('tickerMotionProps', () => {
  it('slides the notification through the header', () => {
    const props = tickerMotionProps(false)

    expect(props.initial).toBeTruthy()
    expect(props.animate).toBeTruthy()
    expect(props.exit).toBeTruthy()
  })

  it('presents the notification statically under reduced motion', () => {
    const props = tickerMotionProps(true)

    expect(props.initial).toBeUndefined()
    expect(props.animate).toBeUndefined()
    expect(props.exit).toBeUndefined()
  })
})
