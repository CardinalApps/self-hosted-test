import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Meta } from '@storybook/react'
import { useAppDispatch } from '../../../hooks/useAppDispatch'

import AppHeader from './AppHeader'
import SSOLogin from '../../interaction/SSOLogin'

import fetchCloudUser from '../../../store/slices/cloudUser/thunks/fetch'
import { setJwt } from '../../../lib/auth/jwt'

import Button from '../../interaction/Button'
import { DrawerLayer } from '../../layout/Drawer'

import { store } from '../../../store'
import { appActions } from '../../../store/slices/app'
import { remoteAccessActions } from '../../../store/slices/remoteAccess'
import { MEDIA_SERVER_HOST } from '../../../../env'
import { mediaServerUserActions, mediaServerUserSelectors } from '../../../store/slices/mediaServerUser'
import { notificationsApi, type NotificationView } from '../../../store/apis/notifications'
import { DRAWER_QUERY_ARGS, TICKER_QUERY_ARGS } from './componenets/NotificationTicker/ticker'

// The logged-in user every header story shows, put back to whatever was there when the story goes away
const useStoryUser = () => {
  useLayoutEffect(() => {
    const previousUser = mediaServerUserSelectors.current(store.getState())

    store.dispatch(mediaServerUserActions.setCurrent({
      userId: 'story-user',
      username: 'storybook',
      roles: [{ id: 'story-role', createdAt: '2026-08-01T00:00:00.000Z', role: 'owner', user: {} }],
    }))

    return () => {
      store.dispatch(mediaServerUserActions.setCurrent(previousUser))
    }
  }, [])
}

const meta = {
  title: 'Feature/AppHeader',
  component: AppHeader,
  argTypes: {},
} satisfies Meta<typeof AppHeader>

export const Admin = () => {
  const dispatch = useAppDispatch()
  useStoryUser()
  const [JWT, setJWT] = useState<string>()

  // Save the JWT in local storage
  useEffect(() => {
    if (!JWT) return
    setJwt(JWT)
    dispatch(fetchCloudUser())
  }, [JWT])

  return (
    <div
      style={{
        marginLeft: -20,
        marginTop: -20,
        marginRight: -20,
      }}
    >
      <AppHeader
        onSwitchAccountClick={() => alert('Switch accounts')}
        loginButton={
          <SSOLogin
            appId="59068b7c-2c67-4d98-aef7-44d37914b86f"
            saveJWTInLocalStorage={false}
            onSSOSuccess={(JWT) => setJWT(JWT)}
          />
        }
      />
    </div>
  )
}

export const Music = () => {
  const dispatch = useAppDispatch()
  useStoryUser()
  const [JWT, setJWT] = useState<string>()

  // Save the JWT in local storage
  useEffect(() => {
    if (!JWT) return
    setJwt(JWT)
    dispatch(fetchCloudUser())
  }, [JWT])

  return (
    <div
      style={{
        marginLeft: -20,
        marginTop: -20,
        marginRight: -20,
      }}
    >
      <AppHeader
        onSwitchAccountClick={() => alert('Switch accounts')}
        loginButton={
          <SSOLogin
            appId="59068b7c-2c67-4d98-aef7-44d37914b86f"
            saveJWTInLocalStorage={false}
            onSSOSuccess={(JWT) => setJWT(JWT)}
          />
        }
      />
    </div>
  )
}

export const Photos = () => {
  const dispatch = useAppDispatch()
  useStoryUser()
  const [JWT, setJWT] = useState<string>()

  // Save the JWT in local storage
  useEffect(() => {
    if (!JWT) return
    setJwt(JWT)
    dispatch(fetchCloudUser())
  }, [JWT])

  return (
    <div
      style={{
        marginLeft: -20,
        marginTop: -20,
        marginRight: -20,
      }}
    >
      <AppHeader
        onSwitchAccountClick={() => alert('Switch accounts')}
        loginButton={
          <SSOLogin
            appId="59068b7c-2c67-4d98-aef7-44d37914b86f"
            saveJWTInLocalStorage={false}
            onSSOSuccess={(JWT) => setJWT(JWT)}
          />
        }
      />
    </div>
  )
}

export const Cinema = () => {
  const dispatch = useAppDispatch()
  useStoryUser()
  const [JWT, setJWT] = useState<string>()

  // Save the JWT in local storage
  useEffect(() => {
    if (!JWT) return
    setJwt(JWT)
    dispatch(fetchCloudUser())
  }, [JWT])

  return (
    <div
      style={{
        marginLeft: -20,
        marginTop: -20,
        marginRight: -20,
      }}
    >
      <AppHeader
        onSwitchAccountClick={() => alert('Switch accounts')}
        loginButton={
          <SSOLogin
            appId="59068b7c-2c67-4d98-aef7-44d37914b86f"
            saveJWTInLocalStorage={false}
            onSSOSuccess={(JWT) => setJWT(JWT)}
          />
        }
      />
    </div>
  )
}

/*
  Storybook has no Media Server to fetch from, so this story writes a local user
  and the notification rows straight into the store. The buttons stand in for the
  server: pushing adds an unread row, reading marks the newest one read.
*/
const storyNotification = (index: number): NotificationView => ({
  notificationId: `story-${index}`,
  type: 'update_available',
  params: { version: `2.${index}.0` },
  body: index % 2 === 0 ? `Build ${index} is ready to install.` : null,
  read: false,
  readAt: null,
  createdAt: new Date(Date.now() + index * 1000).toISOString(),
})

export const WithNotifications = () => {
  const dispatch = useAppDispatch()
  const [pushed, setPushed] = useState<NotificationView[]>([])

  // The ticker never re-announces an id it has already shown, so ids must stay
  // unique across "Clear" — a length-based id would repeat
  const nextId = useRef(1)

  useEffect(() => {
    // The store is shared with every other story and cached to localStorage, so a
    // real logged-in session may already be in it — put it back on the way out
    const previousUser = mediaServerUserSelectors.current(store.getState())

    dispatch(mediaServerUserActions.setCurrent({
      userId: 'story-user',
      username: 'storybook',
      roles: [{ id: 'story-role', createdAt: '2026-08-01T00:00:00.000Z', role: 'owner', user: {} }],
    }))

    return () => {
      dispatch(mediaServerUserActions.setCurrent(previousUser))
      dispatch(notificationsApi.util.upsertQueryData('getNotifications', TICKER_QUERY_ARGS, [[], 0]))
      dispatch(notificationsApi.util.upsertQueryData('getNotifications', DRAWER_QUERY_ARGS, [[], 0]))
    }
  }, [])

  // The ticker reads the unread list, the drawer reads the whole history
  useEffect(() => {
    const unread = pushed.filter((notification) => !notification.read)

    dispatch(notificationsApi.util.upsertQueryData('getNotifications', TICKER_QUERY_ARGS, [unread, unread.length]))
    dispatch(notificationsApi.util.upsertQueryData('getNotifications', DRAWER_QUERY_ARGS, [pushed, pushed.length]))
  }, [pushed])

  const markNewestRead = () => {
    setPushed((all) => {
      const newestUnread = [...all].reverse().find((notification) => !notification.read)
      if (!newestUnread) {
        return all
      }
      return all.map((notification) => notification.notificationId === newestUnread.notificationId
        ? { ...notification, read: true, readAt: new Date().toISOString() }
        : notification,
      )
    })
  }

  return (
    <div
      style={{
        marginLeft: -20,
        marginTop: -20,
        marginRight: -20,
      }}
    >
      <DrawerLayer />
      <AppHeader onSwitchAccountClick={() => alert('Switch accounts')} />
      <div style={{ display: 'flex', gap: 10, padding: 80 }}>
        <Button onClick={() => setPushed((all) => [...all, storyNotification(nextId.current++)])}>
          Push notification
        </Button>
        <Button onClick={markNewestRead}>
          Mark newest read
        </Button>
        <Button onClick={() => setPushed([])}>
          Clear
        </Button>
      </div>
    </div>
  )
}

export default meta

/*
 * The header as the Cardinal-hosted build shows it: the store says the bundle is cloud-hosted and a
 * walk is on file for the origin, so the Connection Status popout carries the path row. Storybook
 * runs on the self-hosted env module, which is why the walk is seeded rather than dialed.
 */
export const CloudHosted = () => {
  const dispatch = useAppDispatch()
  const [JWT, setJWT] = useState<string>()
  const [seeded, setSeeded] = useState(false)

  useStoryUser()

  useLayoutEffect(() => {
    store.dispatch(appActions.setCloudHosted(true))
    store.dispatch(remoteAccessActions.connectionRequested({ instanceId: 'story' }))
    store.dispatch(remoteAccessActions.connectionWalked({
      instanceId: 'story',
      resolved: {
        kind: 'direct',
        origin: MEDIA_SERVER_HOST,
        candidate: { kind: 'lan', hostname: new URL(MEDIA_SERVER_HOST).host, port: 443, url: MEDIA_SERVER_HOST },
        attemptedAt: Date.now(),
      },
    }))
    setSeeded(true)

    return () => {
      store.dispatch(remoteAccessActions.connectionInvalidated({ instanceId: 'story' }))
      store.dispatch(appActions.setCloudHosted(false))
    }
  }, [])

  // Save the JWT in local storage
  useEffect(() => {
    if (!JWT) return
    setJwt(JWT)
    dispatch(fetchCloudUser())
  }, [JWT])

  if (!seeded) return null

  return (
    <div
      style={{
        marginLeft: -20,
        marginTop: -20,
        marginRight: -20,
      }}
    >
      <AppHeader
        onSwitchAccountClick={() => alert('Switch accounts')}
        loginButton={
          <SSOLogin
            appId="59068b7c-2c67-4d98-aef7-44d37914b86f"
            saveJWTInLocalStorage={false}
            onSSOSuccess={(JWT) => setJWT(JWT)}
          />
        }
      />
    </div>
  )
}
