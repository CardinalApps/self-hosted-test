import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, cleanup, renderHook } from '@testing-library/react'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import type { PropsWithChildren } from 'react'

import videoSlice, { videoActions } from '../../store/slices/video'
import { PROGRESS_REPORT_INTERVAL_MS, VIDEO_STATUS } from '../../store/slices/video/constants'
import { probeCanPlay } from '../../components/features/VideoPlayer/canPlay'

import type { VideoEngineHandlers } from '../../lib/videoEngine'
import type { VideoSource } from '../../components/features/VideoPlayer/types'

import useVideoDriver from '.'

class FakeEngine {
  currentSource: VideoSource | null = null
  handlers: Partial<VideoEngineHandlers> = {}
  position = 0
  calls: string[] = []
  destroyed = false

  setHandlers(handlers: Partial<VideoEngineHandlers>) { this.handlers = handlers }
  load(source: VideoSource) { this.currentSource = source; this.calls.push(`load:${source.videoId}`) }
  unload() { this.currentSource = null; this.calls.push('unload') }
  play() { this.calls.push('play') }
  pause() { this.calls.push('pause') }
  seek(seconds: number) { this.position = seconds; this.calls.push(`seek:${seconds}`) }
  setVolume() {}
  setMuted() {}
  setRate() {}
  setSubtitle() {}
  getPosition() { return this.position }
  destroy() { this.destroyed = true }
}

const engines = vi.hoisted(() => ({} as Record<string, FakeEngine>))
const upsertHistory = vi.hoisted(() => vi.fn())
const invalidateTags = vi.hoisted(() => vi.fn(() => ({ type: 'test/invalidateTags' })))

vi.mock('../../lib/videoEngine', () => ({
  getEngine: (id: string) => engines[id],
  ensureEngine: (id: string) => {
    engines[id] ??= new FakeEngine()

    return engines[id]
  },
  destroyEngine: (id: string) => {
    engines[id]?.destroy()
    delete engines[id]
  },
  engineIds: () => Object.keys(engines),
}))

vi.mock('../../store/apis/cinemaHistory', () => ({
  useUpsertCinemaHistoryEntryMutation: () => [upsertHistory],
  cinemaHistoryApi: { util: { invalidateTags } },
}))

vi.mock('../../components/features/VideoPlayer/canPlay', () => ({ probeCanPlay: vi.fn(() => 'probably') }))

vi.mock('./useVideoMediaSession', () => ({ default: () => {} }))

const source = (videoId: string, extra: Partial<VideoSource> = {}): VideoSource => ({
  videoId,
  src: `/stream/${videoId}`,
  mimeType: 'video/mp4',
  title: videoId,
  subtitles: [],
  chapters: [],
  queueItemId: `item-${videoId}`,
  ...extra,
})

const setup = ({ kioskMode = false } = {}) => {
  const store = configureStore({
    reducer: {
      [videoSlice.name]: videoSlice.reducer,
      app: (state = { kioskMode }) => state,
    },
  })
  const wrapper = ({ children }: PropsWithChildren) => <Provider store={store}>{children}</Provider>
  const hook = renderHook(() => useVideoDriver(), { wrapper })
  const dispatch = (action: Parameters<typeof store.dispatch>[0]) => act(() => { store.dispatch(action) })

  return { store, hook, dispatch }
}

const openPlayer = (dispatch: ReturnType<typeof setup>['dispatch'], sources = [source('a'), source('b')]) => {
  dispatch(videoActions.open({ playerId: 'p1', queueId: 'q1', sources, autoplay: true }))

  return engines.p1
}

const historySaved = (videoId: string, seconds: number) => ({ queueItemId: `item-${videoId}`, videoId, seconds })

beforeEach(() => {
  vi.useFakeTimers()
  Object.keys(engines).forEach((id) => delete engines[id])
  upsertHistory.mockReset().mockReturnValue(Promise.resolve())
  invalidateTags.mockClear()
  vi.mocked(probeCanPlay).mockReturnValue('probably')
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('useVideoDriver', () => {
  it('loads and plays a player as soon as it opens', () => {
    const { dispatch } = setup()
    const engine = openPlayer(dispatch)

    expect(engine.calls).toEqual(['load:a', 'play'])
  })

  it('never hands the element a file this browser cannot decode', () => {
    vi.mocked(probeCanPlay).mockReturnValue('no')

    const { store, dispatch } = setup()
    const engine = openPlayer(dispatch)

    expect(engine.calls).toContain('unload')
    expect(engine.calls.some((call) => call.startsWith('load:'))).toBe(false)
    expect(store.getState().video.players.p1.status).toBe(VIDEO_STATUS.UNPLAYABLE)
  })

  describe('watch history', () => {
    it('saves the position on every interval while playing, without refreshing the shelves', () => {
      const { store, dispatch } = setup()
      const engine = openPlayer(dispatch)

      engine.position = 12
      act(() => { vi.advanceTimersByTime(PROGRESS_REPORT_INTERVAL_MS) })

      expect(upsertHistory).toHaveBeenCalledTimes(1)
      expect(upsertHistory).toHaveBeenCalledWith(historySaved('a', 12))
      expect(store.getState().video.players.p1.positionSeconds).toBe(12)
      expect(invalidateTags).not.toHaveBeenCalled()
    })

    it('stops the interval reports while paused', () => {
      const { dispatch } = setup()

      openPlayer(dispatch)
      dispatch(videoActions.pause({ playerId: 'p1' }))
      upsertHistory.mockClear()
      act(() => { vi.advanceTimersByTime(PROGRESS_REPORT_INTERVAL_MS * 3) })

      expect(upsertHistory).not.toHaveBeenCalled()
    })

    it('saves the position on pause and on seek', () => {
      const { dispatch } = setup()
      const engine = openPlayer(dispatch)

      engine.position = 30
      dispatch(videoActions.pause({ playerId: 'p1' }))
      dispatch(videoActions.seekTo({ playerId: 'p1', seconds: 90 }))

      expect(upsertHistory.mock.calls).toEqual([[historySaved('a', 30)], [historySaved('a', 90)]])
    })

    it('saves the end of a video, refreshes the shelves, and moves on to the next one', async () => {
      const { store, dispatch } = setup()
      const engine = openPlayer(dispatch)

      engine.position = 600
      await act(async () => { engine.handlers.onEnded?.() })

      expect(upsertHistory).toHaveBeenCalledWith(historySaved('a', 600))
      expect(invalidateTags).toHaveBeenCalledWith(['CinemaHistory', 'CinemaWatchState'])
      expect(store.getState().video.players.p1.currentIndex).toBe(1)
      expect(engine.calls.at(-2)).toBe('load:b')
    })

    it('saves the position and destroys the engine when a player closes', async () => {
      const { dispatch } = setup()
      const engine = openPlayer(dispatch)

      engine.position = 45
      await act(async () => { dispatch(videoActions.close({ playerId: 'p1' })) })

      expect(upsertHistory).toHaveBeenCalledWith(historySaved('a', 45))
      expect(invalidateTags).toHaveBeenCalled()
      expect(engine.destroyed).toBe(true)
      expect(engines.p1).toBeUndefined()
    })

    it('saves every open player when the tab goes away', () => {
      const { dispatch } = setup()
      const engine = openPlayer(dispatch)

      engine.position = 5
      act(() => { window.dispatchEvent(new Event('pagehide')) })

      expect(upsertHistory).toHaveBeenCalledWith(historySaved('a', 5))
    })

    it('keeps no history in kiosk mode', () => {
      const { dispatch } = setup({ kioskMode: true })

      openPlayer(dispatch)
      act(() => { vi.advanceTimersByTime(PROGRESS_REPORT_INTERVAL_MS) })
      act(() => { window.dispatchEvent(new Event('pagehide')) })

      expect(upsertHistory).not.toHaveBeenCalled()
    })

    it('keeps no history for a source without a queue item', () => {
      const { dispatch } = setup()

      openPlayer(dispatch, [source('a', { queueItemId: undefined })])
      act(() => { vi.advanceTimersByTime(PROGRESS_REPORT_INTERVAL_MS) })

      expect(upsertHistory).not.toHaveBeenCalled()
    })
  })
})
