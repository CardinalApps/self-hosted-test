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
  load(source: VideoSource, at = 0, hlsUrl?: string) {
    this.currentSource = source
    this.calls.push(hlsUrl ? `stream:${source.videoId}@${at}:${hlsUrl}` : `load:${source.videoId}`)
  }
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
const requestPlayback = vi.hoisted(() => vi.fn())
const endPlaybackSession = vi.hoisted(() => vi.fn(() => Promise.resolve()))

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

vi.mock('../../lib/playback', () => ({
  requestPlayback,
  endPlaybackSession,
  playbackUrl: (path: string) => `http://server/api/v1${path}`,
}))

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
  requestPlayback.mockReset()
  endPlaybackSession.mockClear()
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

  describe('a file this browser cannot decode, which the server can convert', () => {
    const convertible = (videoId: string, extra: Partial<VideoSource> = {}) => source(videoId, { convertible: true, ...extra })
    const converting = (session = 's1') => ({
      method: 'audio',
      reason: 'Converting Dolby Digital Plus 5.1 audio to AAC stereo',
      path: `/transcode/sessions/${session}/master.m3u8`,
      session: { id: session, path: `/transcode/sessions/${session}` },
    })
    // Lets the driver's wait on the server's answer run on
    const answered = () => act(async () => { await Promise.resolve(); await Promise.resolve() })

    beforeEach(() => {
      vi.mocked(probeCanPlay).mockReturnValue('no')
    })

    it('asks the server from where the source starts, and plays the stream it answers with', async () => {
      requestPlayback.mockResolvedValue(converting())

      const { store, dispatch } = setup()
      const engine = openPlayer(dispatch, [convertible('a', { resumeAtSeconds: 120 })])

      expect(requestPlayback).toHaveBeenCalledWith('a', { playerId: 'p1', startSeconds: 120 })
      expect(store.getState().video.players.p1).toMatchObject({ status: VIDEO_STATUS.PLAYING, buffering: true })

      await answered()

      expect(engine.calls).toContain('stream:a@120:http://server/api/v1/transcode/sessions/s1/master.m3u8')
      expect(engine.calls.at(-1)).toBe('play')
      expect(store.getState().video.players.p1.stream).toEqual({
        method: 'audio',
        reason: 'Converting Dolby Digital Plus 5.1 audio to AAC stereo',
        sessionPath: '/transcode/sessions/s1',
      })
    })

    it("keeps the server's reason when it cannot convert the file either", async () => {
      requestPlayback.mockResolvedValue({ method: 'none', reason: 'This Media Server has no FFmpeg', path: null, session: null })

      const { store, dispatch } = setup()
      const engine = openPlayer(dispatch, [convertible('a')])
      await answered()

      expect(engine.calls.some((call) => call.startsWith('stream:') || call.startsWith('load:'))).toBe(false)
      expect(store.getState().video.players.p1).toMatchObject({ status: VIDEO_STATUS.UNPLAYABLE, lastError: 'This Media Server has no FFmpeg' })
    })

    it('reports an error when the server cannot be asked', async () => {
      requestPlayback.mockRejectedValue({ status: 503 })

      const { store, dispatch } = setup()
      openPlayer(dispatch, [convertible('a')])
      await answered()

      expect(store.getState().video.players.p1).toMatchObject({ status: VIDEO_STATUS.ERROR, lastError: 'playback request failed 503' })
    })

    it('ends the conversion when the player closes', async () => {
      requestPlayback.mockResolvedValue(converting())

      const { dispatch } = setup()
      openPlayer(dispatch, [convertible('a')])
      await answered()
      expect(endPlaybackSession).not.toHaveBeenCalled()

      dispatch(videoActions.close({ playerId: 'p1' }))
      expect(endPlaybackSession).toHaveBeenCalledWith('/transcode/sessions/s1')
    })

    it('ends the conversion when the player moves to its next source', async () => {
      requestPlayback.mockResolvedValueOnce(converting('s1')).mockResolvedValueOnce(converting('s2'))

      const { dispatch } = setup()
      const engine = openPlayer(dispatch, [convertible('a'), convertible('b')])
      await answered()

      dispatch(videoActions.next({ playerId: 'p1' }))
      expect(endPlaybackSession).toHaveBeenCalledWith('/transcode/sessions/s1')
      await answered()

      expect(engine.calls).toContain('stream:b@0:http://server/api/v1/transcode/sessions/s2/master.m3u8')
    })

    it('ends a conversion that answers after its player has gone, and plays nothing', async () => {
      let answer: (value: unknown) => void = () => {}
      requestPlayback.mockReturnValue(new Promise((resolve) => { answer = resolve }))

      const { dispatch } = setup()
      const engine = openPlayer(dispatch, [convertible('a')])
      dispatch(videoActions.close({ playerId: 'p1' }))

      answer(converting())
      await answered()

      expect(endPlaybackSession).toHaveBeenCalledWith('/transcode/sessions/s1')
      expect(engine.calls.some((call) => call.startsWith('stream:'))).toBe(false)
    })

    it('asks for a new conversion where it stopped when resumed after a long pause', async () => {
      requestPlayback.mockResolvedValueOnce(converting('s1')).mockResolvedValueOnce(converting('s2'))

      const { dispatch } = setup()
      const engine = openPlayer(dispatch, [convertible('a')])
      await answered()

      engine.position = 300
      dispatch(videoActions.pause({ playerId: 'p1' }))
      vi.advanceTimersByTime(60_000)
      dispatch(videoActions.play({ playerId: 'p1' }))
      expect(requestPlayback).toHaveBeenCalledTimes(1)

      dispatch(videoActions.pause({ playerId: 'p1' }))
      vi.advanceTimersByTime(111_000)
      dispatch(videoActions.play({ playerId: 'p1' }))

      expect(requestPlayback).toHaveBeenLastCalledWith('a', { playerId: 'p1', startSeconds: 300 })
      expect(endPlaybackSession).toHaveBeenCalledWith('/transcode/sessions/s1')

      await answered()
      expect(engine.calls).toContain('stream:a@300:http://server/api/v1/transcode/sessions/s2/master.m3u8')
    })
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

    it('saves where the viewer left a video for the next or the previous one', async () => {
      const { store, dispatch } = setup()
      const engine = openPlayer(dispatch)

      engine.position = 120
      await act(async () => { store.dispatch(videoActions.next({ playerId: 'p1' })) })
      expect(upsertHistory.mock.calls).toEqual([[historySaved('a', 120)]])
      expect(invalidateTags).toHaveBeenCalledWith(['CinemaHistory', 'CinemaWatchState'])

      engine.position = 30
      await act(async () => { store.dispatch(videoActions.previous({ playerId: 'p1' })) })
      expect(upsertHistory.mock.calls.at(-1)).toEqual([historySaved('b', 30)])
      expect(store.getState().video.players.p1.currentIndex).toBe(0)
    })

    it('saves the end of a video once when it moves on by itself', async () => {
      const { dispatch } = setup()
      const engine = openPlayer(dispatch)

      engine.position = 600
      await act(async () => { engine.handlers.onEnded?.() })

      expect(upsertHistory.mock.calls).toEqual([[historySaved('a', 600)]])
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
