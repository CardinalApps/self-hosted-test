import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import * as React from 'react'
import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'
import { Provider } from 'react-redux'

import { store } from '../../store'
import useHowler from './index'
import playThunk from '../../store/slices/music/thunks/play'
import { CACHED_SEEK_SESSION_STORAGE_KEY, PLAYBACK_STATE } from '../../store/slices/music/constants'
import { globalActions } from '../../store/constants/actions'
import { CLOUD_USER_JWT_LOCALSTORAGE_KEY, MEDIA_SERVER_USER_JWT_LOCALSTORAGE_KEY } from '../../lib/auth/jwt'
import { setMediaServerHost } from '../../../env.cloud'

// The Cardinal-hosted build swaps env.ts for env.cloud.ts through a bundler alias; this is that alias.
vi.mock('../../../env', () => import('../../../env.cloud'))

/*
  A stand-in for Howler that records what each stream was created with and lets a test fire the
  events the hook listens for. Nothing here touches the network or an audio element.
*/
/* React 18.3 exports `act`, the @types/react this workspace pins does not, and the copy in
   react-dom/test-utils warns on every call that it is the wrong one. */
const act = (React as unknown as { act: (scope: () => void | Promise<void>) => Promise<void> }).act

const { howls } = vi.hoisted(() => ({ howls: [] as FakeHowl[] }))

type FakeHowl = {
  src: string,
  autoplay: boolean,
  handlers: Record<string, () => void>,
  seek: ReturnType<typeof vi.fn>,
  playing: ReturnType<typeof vi.fn>,
  unload: ReturnType<typeof vi.fn>,
  play: ReturnType<typeof vi.fn>,
  pause: ReturnType<typeof vi.fn>,
  on: (event: string, handler: () => void) => void,
  _sounds: unknown[],
}

vi.mock('howler', () => ({
  Howl: class {
    src: string
    autoplay: boolean
    handlers: Record<string, () => void> = {}
    seek = vi.fn()
    playing = vi.fn(() => false)
    unload = vi.fn()
    play = vi.fn()
    pause = vi.fn()
    _sounds = []

    constructor(options: { src: string[], autoplay: boolean }) {
      this.src = options.src[0]
      this.autoplay = options.autoplay
      howls.push(this as unknown as FakeHowl)
    }

    on(event: string, handler: () => void) {
      this.handlers[event] = handler
    }
  },
}))

const LAN = 'https://192-168-2-239.abc.connect.cardinalapps.host:24900'
const RELAY = 'https://relay.cardinalapps.host/relay/abc'
const CLOUD_JWT = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1c2VyIn0.cloud'
const MEDIA_JWT = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJsb2NhbCJ9.media'

const Harness = () => {
  useHowler()
  return null
}

let root: Root
let container: HTMLDivElement

const mount = async () => {
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => {
    root.render(
      <Provider store={store}>
        <Harness />
      </Provider>,
    )
  })
}

// Seeds one player the way the play thunk does, which leaves it loading its stream
const seedPlayer = async (playerId = 'p1', trackId = 'track-1') => {
  await act(async () => {
    store.dispatch(playThunk.fulfilled({
      create: [{ trackId, generatedPlayerId: playerId, now: 1, queue: undefined, currentQueueItem: undefined }],
      remove: [],
      resume: [],
      pause: [],
    } as never, 'request', {} as never))
  })
}

const loaded = async (howl: FakeHowl) => {
  await act(async () => {
    howl.handlers.load()
  })
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.useFakeTimers()
  howls.length = 0
  localStorage.setItem(CLOUD_USER_JWT_LOCALSTORAGE_KEY, CLOUD_JWT)
  localStorage.setItem(MEDIA_SERVER_USER_JWT_LOCALSTORAGE_KEY, MEDIA_JWT)
  sessionStorage.setItem(CACHED_SEEK_SESSION_STORAGE_KEY, '{}')
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })))
  setMediaServerHost(LAN, 'direct')
})

afterEach(async () => {
  await act(async () => {
    root?.unmount()
  })
  container?.remove()
  store.dispatch({ type: globalActions.RESET })
  setMediaServerHost(null)
  localStorage.clear()
  sessionStorage.clear()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('useHowler on a connection change', () => {
  it('rebuilds a playing stream on the new origin at the position it had reached', async () => {
    await mount()
    await seedPlayer()

    expect(howls).toHaveLength(1)
    const [first] = howls
    expect(first.src.startsWith(`${LAN}/api/v1/music/stream/track-1`)).toBe(true)

    await loaded(first)
    expect(store.getState().audio.players.p1.state).toBe(PLAYBACK_STATE.PLAYING)
    first.seek.mockReturnValue(42)

    await act(async () => {
      setMediaServerHost(RELAY, 'relay')
    })

    expect(first.unload).toHaveBeenCalledTimes(1)
    expect(howls).toHaveLength(2)

    const [, second] = howls
    expect(second.src.startsWith(`${RELAY}/api/v1/music/stream/track-1`)).toBe(true)
    expect(second.src).toContain(`token=${MEDIA_JWT}`)
    expect(second.autoplay).toBe(true)

    await loaded(second)
    expect(second.seek).toHaveBeenCalledWith(42)
    expect(store.getState().audio.players.p1.state).toBe(PLAYBACK_STATE.PLAYING)
  })

  // A media element cannot send the cloud token in a header, and the relay admits nothing without it
  it('carries the cloud token in the URL when the new path is the relay', async () => {
    await mount()
    await seedPlayer()
    await loaded(howls[0])

    await act(async () => {
      setMediaServerHost(RELAY, 'relay')
    })

    expect(howls[1].src).toContain(`cardinaltolkien=${CLOUD_JWT}`)
    expect(howls[0].src).not.toContain('cardinaltolkien=')
  })

  it('keeps a paused stream paused on the new origin', async () => {
    await mount()
    await seedPlayer()
    await loaded(howls[0])

    await act(async () => {
      store.dispatch({ type: 'audio/pause', payload: 'p1' })
    })
    expect(store.getState().audio.players.p1.state).toBe(PLAYBACK_STATE.PAUSED)

    await act(async () => {
      setMediaServerHost(RELAY, 'relay')
    })

    expect(howls).toHaveLength(2)
    expect(howls[1].autoplay).toBe(false)

    await loaded(howls[1])
    expect(store.getState().audio.players.p1.state).toBe(PLAYBACK_STATE.PAUSED)
  })

  it('leaves the stream alone when the connection does not change', async () => {
    await mount()
    await seedPlayer()
    await loaded(howls[0])

    await act(async () => {
      setMediaServerHost(LAN, 'direct')
    })

    expect(howls).toHaveLength(1)
    expect(howls[0].unload).not.toHaveBeenCalled()
  })

  it('has nothing to rebuild when the connection is dropped', async () => {
    await mount()
    await seedPlayer()
    await loaded(howls[0])

    await act(async () => {
      setMediaServerHost(null)
    })

    expect(howls).toHaveLength(1)
  })
})
