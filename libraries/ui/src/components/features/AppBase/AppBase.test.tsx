import { StrictMode } from 'react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render } from '@testing-library/react'
import { Provider } from 'react-redux'

import AppBase from './AppBase'
import { store } from '../../../store'
import { globalActions } from '../../../store/constants/actions'
import { toastActions } from '../../../store/slices/toast'
import { settingsActions } from '../../../store/slices/settings'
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

const renderAppBase = () => {
  const router = {
    navigate: vi.fn(),
    location: { pathname: '/' },
  } as unknown as RouterContextType

  return render(
    <StrictMode>
      <Provider store={store}>
        <AppBase app={CardinalApp.MUSIC} router={router} />
      </Provider>
    </StrictMode>,
  )
}

// Lets the requests the mount started settle, along with whatever they dispatch
const settle = () => act(async () => {
  await new Promise((resolve) => setTimeout(resolve, 0))
})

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
