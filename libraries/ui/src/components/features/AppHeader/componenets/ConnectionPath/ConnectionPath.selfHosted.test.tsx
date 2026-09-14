import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import * as React from 'react'
import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'
import { Provider } from 'react-redux'

import ConnectionPath from './index'
import { store } from '../../../../../store'
import { remoteAccessActions } from '../../../../../store/slices/remoteAccess'
import { appActions } from '../../../../../store/slices/app'
import { MEDIA_SERVER_HOST } from '../../../../../../env'

/* The one test that runs against env.ts as the self-hosted bundle does: no alias, so the origin is
   the browser's own and there is no path to name. Kept apart from the cloud tests because a module
   mock is per file. */

// React 18.3 exports `act`, the @types/react this workspace pins does not.
const act = (React as unknown as { act: (scope: () => void | Promise<void>) => Promise<void> }).act

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

describe('ConnectionPath on a self-hosted build', () => {
  it('renders nothing, even with a walk on file for the origin', () => {
    // Nothing self-hosted walks a plan; this is the belt to the env module's braces
    store.dispatch(remoteAccessActions.connectionResolved({ instanceId: 'inst-1', plan: { kind: 'relay', url: 'http://localhost:3080' } }))
    store.dispatch(remoteAccessActions.connectionWalked({
      instanceId: 'inst-1',
      resolved: { kind: 'relay', origin: 'http://localhost:3080', attemptedAt: Date.now() },
    }))

    act(() => {
      root.render(
        <Provider store={store}>
          <ConnectionPath />
        </Provider>,
      )
    })

    expect(container.innerHTML).toBe('')

    store.dispatch(remoteAccessActions.connectionInvalidated({ instanceId: 'inst-1' }))
  })

  /* Storybook runs on this env module too. With the store saying the bundle is cloud-hosted, a walk
     on file for the origin is enough to draw the row, which is how the stories show every path. */
  it("renders the walk's path once the store says the bundle is cloud-hosted", () => {
    store.dispatch(appActions.setCloudHosted(true))
    store.dispatch(remoteAccessActions.connectionResolved({ instanceId: 'inst-2', plan: { kind: 'relay', url: MEDIA_SERVER_HOST } }))
    store.dispatch(remoteAccessActions.connectionWalked({
      instanceId: 'inst-2',
      resolved: { kind: 'relay', origin: MEDIA_SERVER_HOST, attemptedAt: Date.now() },
    }))

    act(() => {
      root.render(
        <Provider store={store}>
          <ConnectionPath />
        </Provider>,
      )
    })

    expect(container.querySelector('[data-status="relay"]')).not.toBeNull()

    store.dispatch(remoteAccessActions.connectionInvalidated({ instanceId: 'inst-2' }))
    store.dispatch(appActions.setCloudHosted(false))
  })
})
