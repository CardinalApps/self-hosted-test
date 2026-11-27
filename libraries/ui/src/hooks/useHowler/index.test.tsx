import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import * as React from 'react'
import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'
import { Provider } from 'react-redux'

import { store } from '../../store'
import useHowler from './index'
import playThunk from '../../store/slices/music/thunks/play'
import nextThunk from '../../store/slices/music/thunks/next'
import { PLAYBACK_STATE } from '../../store/slices/music/constants'
import { globalActions } from '../../store/constants/actions'
import { settingsActions } from '../../store/slices/settings'
import { toastActions } from '../../store/slices/toast'
import { CLOUD_USER_JWT_LOCALSTORAGE_KEY, MEDIA_SERVER_USER_JWT_LOCALSTORAGE_KEY } from '../../lib/auth/jwt'
import { setMediaServerHost } from '../../../env.cloud'
import { registerTokenRefreshProvider } from '../../lib/mediaServer/mediaServerAPI'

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
  state: ReturnType<typeof vi.fn>,
  duration: ReturnType<typeof vi.fn>,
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
    state = vi.fn(() => 'loading')
    duration = vi.fn(() => 180)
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
  howl.state.mockReturnValue('loaded')
  await act(async () => {
    howl.handlers.load()
  })
}

// The positions sent to the history endpoint, in the order they were sent
const reportedPositions = async () => {
  const bodies = await Promise.all(vi.mocked(fetch).mock.calls.map(async ([input, init]) => {
    const request = input instanceof Request ? input : new Request(String(input), init)
    return request.url.includes('/music/history') ? await request.clone().json() : null
  }))

  return bodies.filter(Boolean).map((body) => body.seconds)
}

// Lets the history mutation reach the stubbed fetch
const flush = () => act(async () => {
  await vi.advanceTimersByTimeAsync(0)
})

const jwtExpiringIn = (seconds: number, sub = 'local') => (
  `e30.${btoa(JSON.stringify({ sub, exp: Math.floor(Date.now() / 1000) + seconds }))}.sig`
)

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.useFakeTimers()
  howls.length = 0
  localStorage.setItem(CLOUD_USER_JWT_LOCALSTORAGE_KEY, CLOUD_JWT)
  localStorage.setItem(MEDIA_SERVER_USER_JWT_LOCALSTORAGE_KEY, MEDIA_JWT)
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

describe('useHowler history reports', () => {
  it('reports where the new track starts, not where the last one on the player stopped', async () => {
    await mount()
    await seedPlayer()
    await loaded(howls[0])
    howls[0].seek.mockReturnValue(99)

    await act(async () => {
      store.dispatch(nextThunk.fulfilled({
        playerId: 'p1',
        update: { trackId: 'track-2', state: PLAYBACK_STATE.LOADING },
      } as never, 'request', {} as never))
    })
    await loaded(howls[1])
    await flush()

    expect(howls[1].src).toContain('/stream/track-2')
    expect((await reportedPositions()).at(-1)).toBe(0)
  })

  it('reports the whole track when it plays to the end', async () => {
    await mount()
    await seedPlayer()
    await loaded(howls[0])

    await act(async () => {
      howls[0].handlers.end()
    })
    await flush()

    expect(await reportedPositions()).toEqual([0, 180])
  })

  // Howler resets a stream's position before it emits 'stop', so the position has to be read before the unload
  it('reports where a playing track had got to when the player is removed', async () => {
    await mount()
    await seedPlayer()
    await loaded(howls[0])
    howls[0].playing.mockReturnValue(true)
    howls[0].seek.mockReturnValue(73)

    await act(async () => {
      store.dispatch({ type: 'audio/stop', payload: 'p1' })
    })
    await flush()

    expect(howls[0].unload).toHaveBeenCalled()
    expect(await reportedPositions()).toEqual([0, 73])
  })
})

describe('useHowler when the stream token has expired', () => {
  const expired = jwtExpiringIn(-60)
  const fresh = jwtExpiringIn(900, 'fresh')

  // The stream URL carries the 15-minute access token, so a seek after it lapses is refused
  it('rebuilds the stream with a fresh token at the same position', async () => {
    localStorage.setItem(MEDIA_SERVER_USER_JWT_LOCALSTORAGE_KEY, expired)
    registerTokenRefreshProvider(async () => {
      localStorage.setItem(MEDIA_SERVER_USER_JWT_LOCALSTORAGE_KEY, fresh)
      return fresh
    })

    await mount()
    await seedPlayer()
    await loaded(howls[0])
    howls[0].seek.mockReturnValue(42)

    await act(async () => {
      howls[0].handlers.loaderror()
    })

    expect(howls[0].unload).toHaveBeenCalled()
    expect(howls).toHaveLength(2)
    expect(howls[1].src).toContain(`token=${fresh}`)
    expect(howls[1].autoplay).toBe(true)

    await loaded(howls[1])
    expect(howls[1].seek).toHaveBeenCalledWith(42)
  })

  it('leaves a stream alone when its token was still good', async () => {
    localStorage.setItem(MEDIA_SERVER_USER_JWT_LOCALSTORAGE_KEY, fresh)

    await mount()
    await seedPlayer()
    await loaded(howls[0])

    await act(async () => {
      howls[0].handlers.loaderror()
    })

    expect(howls).toHaveLength(1)
  })

  it('gives up when the session cannot be refreshed', async () => {
    localStorage.setItem(MEDIA_SERVER_USER_JWT_LOCALSTORAGE_KEY, expired)
    registerTokenRefreshProvider(async () => {
      throw new Error('refresh refused')
    })

    await mount()
    await seedPlayer()
    await loaded(howls[0])

    await act(async () => {
      howls[0].handlers.loaderror()
    })

    expect(howls).toHaveLength(1)
  })
})

describe('useHowler playback timeout', () => {
  const PLAYBACK_TIMEOUT = 8000

  const toasts = () => store.getState().toast.queue

  const waitOutTimeout = () => act(async () => {
    await vi.advanceTimersByTimeAsync(PLAYBACK_TIMEOUT)
  })

  beforeEach(() => {
    store.dispatch(settingsActions.set({ key: 'audio_playback_timeout', value: PLAYBACK_TIMEOUT }))
    store.dispatch(toastActions.flushQueue())
  })

  it('skips a stream that never loads and says so', async () => {
    await mount()
    await seedPlayer()
    await waitOutTimeout()

    expect(howls[0].unload).toHaveBeenCalled()
    expect(toasts()).toHaveLength(1)
  })

  it('forgets the timeout of a stream that was skipped before it loaded', async () => {
    await mount()
    await seedPlayer()

    await act(async () => {
      store.dispatch(nextThunk.fulfilled({
        playerId: 'p1',
        update: { trackId: 'track-2', state: PLAYBACK_STATE.LOADING },
      } as never, 'request', {} as never))
    })
    await loaded(howls[1])
    await waitOutTimeout()

    expect(toasts()).toHaveLength(0)
    expect(store.getState().audio.players.p1.trackId).toBe('track-2')
  })

  it('does not skip a track whose stream was rebuilt on a new origin before it loaded', async () => {
    await mount()
    await seedPlayer()

    await act(async () => {
      setMediaServerHost(RELAY, 'relay')
    })
    await loaded(howls[1])
    await waitOutTimeout()

    expect(howls[1].unload).not.toHaveBeenCalled()
    expect(toasts()).toHaveLength(0)
    expect(store.getState().audio.players.p1.state).toBe(PLAYBACK_STATE.PLAYING)
  })

  it('does not skip a track that was still loading when the app started', async () => {
    await seedPlayer()
    await mount()

    const current = howls.at(-1)
    await loaded(current)
    await waitOutTimeout()

    expect(current.unload).not.toHaveBeenCalled()
    expect(toasts()).toHaveLength(0)
    expect(store.getState().audio.players.p1.state).toBe(PLAYBACK_STATE.PLAYING)
  })
})
