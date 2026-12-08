import { StrictMode } from 'react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render } from '@testing-library/react'
import { Provider } from 'react-redux'

import AppBase from './AppBase'
import { store } from '../../../store'
import { globalActions } from '../../../store/constants/actions'
import { toastActions, toastSelectors } from '../../../store/slices/toast'
import { settingsActions } from '../../../store/slices/settings'
import { mediaServerActions } from '../../../store/slices/mediaServer'
import { mediaServerUserActions } from '../../../store/slices/mediaServerUser'
import healthCheck from '../../../store/slices/mediaServer/thunks/healthCheck'
import { setJWT, JWT_TYPE } from '../../../lib/auth/jwt'
import { CardinalApp } from '../../../lib/env/cardinal'
import type { RouterContextType } from '../../../context/router'

const { api, middleware, handle401 } = vi.hoisted(() => ({
  api: vi.fn(),
  middleware: {} as Record<string, (...args: unknown[]) => unknown>,
  handle401: vi.fn(),
}))

vi.mock('../../../lib/mediaServer/mediaServerAPI', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../../lib/mediaServer/mediaServerAPI')>()

  return {
    ...original,
    default: api,
    registerMediaServerAPIMiddleware: (name: string, fn: (...args: unknown[]) => unknown) => {
      middleware[name] = fn
      original.registerMediaServerAPIMiddleware(name, fn)
    },
  }
})

vi.mock('./middleware/handle401', async (importOriginal) => ({
  ...await importOriginal<typeof import('./middleware/handle401')>(),
  default: handle401,
}))

// The shell's own effects are what is under test, not the trees and listeners it mounts
const { Nothing, PassThrough } = vi.hoisted(() => ({
  Nothing: () => null,
  PassThrough: ({ children }: { children?: ReactNode }) => children,
}))
vi.mock('./AppPrivate', () => ({ default: Nothing }))
vi.mock('./AppPublic', () => ({ default: Nothing }))
vi.mock('./AppLoading', () => ({ default: Nothing }))
vi.mock('./DevTools', () => ({ default: Nothing }))
vi.mock('../AppHeader', () => ({ default: Nothing }))
vi.mock('../PhotoViewer/PhotoViewerLayer', () => ({ default: Nothing }))
vi.mock('../../interaction/Toast', () => ({ Toaster: Nothing }))
vi.mock('../../layout/Modal', () => ({ ModalLayer: Nothing }))
vi.mock('../../layout/Drawer', () => ({ DrawerLayer: Nothing }))
vi.mock('../../interaction/ContextMenu', () => ({
  ContextMenuRightClickSurface: PassThrough,
  ContextMenuDOMLayer: PassThrough,
}))
vi.mock('../../../hooks/useServerSideEvents', () => ({ default: () => undefined }))
vi.mock('../../../hooks/useHowler', () => ({ default: () => undefined }))
vi.mock('../../../hooks/useKeyboardShortcuts', () => ({ default: () => undefined }))
vi.mock('../../../hooks/useAppliedTheme', () => ({ default: () => ({ resolvedBaseTheme: 'dark' }) }))
vi.mock('../../../store/apis/instance', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../../store/apis/instance')>(),
  useGetInstanceQuery: () => ({ data: undefined }),
}))

// An unsigned JWT whose exp is `secondsFromNow` away; only the payload is read
const jwtExpiringIn = (secondsFromNow: number): string => {
  const encode = (value: object) => btoa(JSON.stringify(value)).replace(/=+$/, '')
  return `${encode({ alg: 'none' })}.${encode({ exp: Math.floor(Date.now() / 1000) + secondsFromNow })}.sig`
}

const callsTo = (endpoint: string) => api.mock.calls.filter(([called]) => called === endpoint).length

const renderAppBase = (props: { onMediaServerRequiresFirstTimeSetup?: () => void } = {}) => {
  const router = {
    navigate: vi.fn(),
    location: { pathname: '/' },
  } as unknown as RouterContextType

  return render(
    <StrictMode>
      <Provider store={store}>
        <AppBase app={CardinalApp.MUSIC} router={router} {...props} />
      </Provider>
    </StrictMode>,
  )
}

// Lets the requests the mount started settle, along with whatever they dispatch
const settle = () => act(async () => {
  await new Promise((resolve) => setTimeout(resolve, 0))
})

const logIn = () => {
  setJWT(jwtExpiringIn(600), JWT_TYPE.MEDIA_SERVER_USER)
  store.dispatch(mediaServerUserActions.setCurrent({ userId: 'u1' } as never))
  store.dispatch(mediaServerActions.setFirstTimeSetupComplete(true))
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  store.dispatch({ type: globalActions.RESET })
  store.dispatch(toastActions.flushQueue())
  api.mockReset()
  api.mockImplementation(() => new Promise(() => undefined))
  handle401.mockReset()
})

afterEach(() => {
  cleanup()
})

describe('AppBase', () => {
  it('refreshes a missing session once', async () => {
    api.mockImplementation((endpoint: string) => endpoint === '/auth/refresh'
      ? Promise.resolve({ JWT: jwtExpiringIn(600), scope: 'local' })
      : new Promise(() => undefined))

    renderAppBase()
    await settle()

    expect(callsTo('/auth/refresh')).toBe(1)
  })

  it('sends one health check on mount when the health is unknown', async () => {
    renderAppBase()
    await settle()

    expect(callsTo('/health')).toBe(1)
  })

  // The health is persisted with the store, so a reload while the server is down mounts straight into 'error'
  it('announces a persisted health error once', async () => {
    store.dispatch(healthCheck.rejected(new Error('down'), 'request'))

    renderAppBase()
    await settle()

    expect(toastSelectors.numInQueue(store.getState())).toBe(1)
  })

  it('hands a server that needs setup over once', async () => {
    store.dispatch(healthCheck.fulfilled({ state: 'not_setup' } as never, 'request'))
    const onMediaServerRequiresFirstTimeSetup = vi.fn()

    renderAppBase({ onMediaServerRequiresFirstTimeSetup })
    await settle()

    expect(onMediaServerRequiresFirstTimeSetup).toHaveBeenCalledTimes(1)
  })

  it('syncs settings and reloads the user once for a session it starts with', async () => {
    logIn()

    renderAppBase()
    await settle()

    expect(callsTo(`/settings/${CardinalApp.MUSIC}`)).toBe(1)
    expect(callsTo('/users/current')).toBe(1)
  })

  // The Cardinal-hosted build signs in at its gate, before the app has asked the server anything
  it('syncs settings once a session it starts with learns the server is set up', async () => {
    setJWT(jwtExpiringIn(600), JWT_TYPE.MEDIA_SERVER_USER)
    store.dispatch(mediaServerUserActions.setCurrent({ userId: 'u1' } as never))
    api.mockImplementation((endpoint: string) => endpoint === '/health'
      ? Promise.resolve({ state: 'normal' })
      : new Promise(() => undefined))

    renderAppBase()
    await settle()
    await settle()

    expect(callsTo(`/settings/${CardinalApp.MUSIC}`)).toBe(1)
  })

  // A session the gate resumed, or one whose user never reached the cached store, has a token and nobody in the store
  it('fetches the user for a session that has a token and no user, once', async () => {
    setJWT(jwtExpiringIn(600), JWT_TYPE.MEDIA_SERVER_USER)
    api.mockImplementation((endpoint: string) => endpoint === '/users/current'
      ? Promise.resolve({ localUser: { userId: 'u1' } })
      : new Promise(() => undefined))

    renderAppBase()
    await settle()
    await settle()

    expect(callsTo('/users/current')).toBe(1)
    expect(store.getState().mediaServerUser.current).toEqual({ userId: 'u1' })
  })

  it('holds the settings sync and the user reload until a missing session has been refreshed', async () => {
    store.dispatch(mediaServerUserActions.setCurrent({ userId: 'u1' } as never))
    store.dispatch(mediaServerActions.setFirstTimeSetupComplete(true))

    renderAppBase()
    await settle()

    expect(callsTo(`/settings/${CardinalApp.MUSIC}`)).toBe(0)
    expect(callsTo('/users/current')).toBe(0)
    expect(store.getState().mediaServerUser.current).toEqual({ userId: 'u1' })
  })

  it('announces a failed settings sync once', async () => {
    logIn()
    api.mockImplementation((endpoint: string) => endpoint.startsWith('/settings/')
      ? Promise.reject(new Error('down'))
      : new Promise(() => undefined))

    renderAppBase()
    await settle()

    expect(toastSelectors.numInQueue(store.getState())).toBe(1)
  })

  it('hands the 401 middleware the language at the time of the refusal', async () => {
    renderAppBase()
    await settle()

    act(() => {
      store.dispatch(settingsActions.set({ key: 'lang', value: 'fr' }))
    })
    await middleware.handle_401?.(new Response(null, { status: 401 }), '/users/current', 'GET', {})

    expect(handle401).toHaveBeenCalledWith(
      expect.anything(), '/users/current', 'GET', {}, expect.any(Function), 'fr',
    )
  })
})
