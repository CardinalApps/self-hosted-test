import { describe, it, expect } from 'vitest'

import videoSlice, { videoActions, videoCommands, videoReports, videoSelectors } from './index'
import { PIP_CORNER, PRESENTATION, VIDEO_STATUS } from './constants'
import type { VideoSliceState } from './index'
import type { VideoSource } from '../../../components/features/VideoPlayer/types'

const reducer = videoSlice.reducer
const freshState = () => reducer(undefined, { type: '@@INIT' })

const source = (videoId: string, extra: Partial<VideoSource> = {}): VideoSource => ({
  videoId,
  src: `/stream/${videoId}`,
  mimeType: 'video/mp4',
  title: videoId,
  subtitles: [],
  chapters: [],
  ...extra,
})

const open = (
  state: VideoSliceState,
  playerId: string,
  sources: VideoSource[],
  { autoplay = false, now = 1000 }: { autoplay?: boolean, now?: number } = {},
) => reducer(state, videoActions.open({ playerId, queueId: `queue-${playerId}`, sources, autoplay, now }))

const run = (state: VideoSliceState, ...actions: Parameters<typeof reducer>[1][]) => (
  actions.reduce((next, action) => reducer(next, action), state)
)

describe('video commands', () => {
  it('opens a player on an ordered list, in a picture-in-picture window in the bottom left', () => {
    const state = open(freshState(), 'p1', [source('a'), source('b')], { autoplay: true, now: 5 })
    const player = state.players.p1

    expect(player.sources).toHaveLength(2)
    expect(player.currentIndex).toBe(0)
    expect(player.status).toBe(VIDEO_STATUS.PLAYING)
    expect(player.playbackStartedAt).toBe(5)
    expect(player.presentation).toBe(PRESENTATION.PIP)
    expect(player.pip.corner).toBe(PIP_CORNER.BOTTOM_LEFT)
  })

  it('opens each new window in a free corner, and shares one once all four are taken', () => {
    let state = freshState()

    ;['p1', 'p2', 'p3', 'p4', 'p5'].forEach((id) => {
      state = open(state, id, [source(id)])
    })

    expect(['p1', 'p2', 'p3', 'p4', 'p5'].map((id) => state.players[id].pip.corner)).toEqual([
      PIP_CORNER.BOTTOM_LEFT,
      PIP_CORNER.BOTTOM_RIGHT,
      PIP_CORNER.TOP_LEFT,
      PIP_CORNER.TOP_RIGHT,
      PIP_CORNER.BOTTOM_LEFT,
    ])
  })

  it('starts a source at its resume point and arms a seek for it', () => {
    const player = open(freshState(), 'p1', [source('a', { resumeAtSeconds: 610 })]).players.p1

    expect(player.positionSeconds).toBe(610)
    expect(player.seekRequestId).toBe(1)
  })

  it('gives a new player the preferences the last one left behind', () => {
    let state = open(freshState(), 'p1', [source('a')])

    state = run(
      state,
      videoActions.setVolume({ playerId: 'p1', volume: 0.4 }),
      videoActions.setMuted({ playerId: 'p1', muted: true }),
      videoActions.setRate({ playerId: 'p1', rate: 1.5 }),
    )
    state = open(state, 'p2', [source('b')])

    expect(state.players.p2).toMatchObject({ volume: 0.4, muted: true, rate: 1.5 })
  })

  it('switches on subtitles in the language the viewer last picked', () => {
    const english = { id: 'en', label: 'English', language: 'en', src: '/en.vtt', kind: 'external' as const }
    let state = open(freshState(), 'p1', [source('a', { subtitles: [english] })])

    state = reducer(state, videoActions.selectSubtitle({ playerId: 'p1', subtitleId: 'en' }))
    state = open(state, 'p2', [source('b', { subtitles: [{ ...english, id: 'b-en' }] })])

    expect(state.players.p2.selectedSubtitleId).toBe('b-en')
  })

  it('toggles between playing and paused, and starts a finished list over', () => {
    let state = open(freshState(), 'p1', [source('a'), source('b')])

    state = reducer(state, videoActions.togglePlay({ playerId: 'p1', now: 10 }))
    expect(state.players.p1.status).toBe(VIDEO_STATUS.PLAYING)

    state = reducer(state, videoActions.togglePlay({ playerId: 'p1' }))
    expect(state.players.p1.status).toBe(VIDEO_STATUS.PAUSED)

    state = run(state, videoActions.next({ playerId: 'p1' }), videoActions.next({ playerId: 'p1' }))
    expect(state.players.p1.status).toBe(VIDEO_STATUS.ENDED)

    state = reducer(state, videoActions.play({ playerId: 'p1' }))
    expect(state.players.p1.currentIndex).toBe(0)
    expect(state.players.p1.status).toBe(VIDEO_STATUS.PLAYING)
  })

  it('refuses to play a file the browser cannot decode', () => {
    let state = open(freshState(), 'p1', [source('a')])

    state = run(
      state,
      videoActions.reportStatus({ playerId: 'p1', status: VIDEO_STATUS.UNPLAYABLE }),
      videoActions.play({ playerId: 'p1' }),
    )

    expect(state.players.p1.status).toBe(VIDEO_STATUS.UNPLAYABLE)
  })

  it('seeks relative to the position the caller saw, clamped to the film', () => {
    let state = open(freshState(), 'p1', [source('a')])

    state = run(
      state,
      videoActions.reportDuration({ playerId: 'p1', seconds: 100 }),
      videoActions.seekBy({ playerId: 'p1', seconds: 10, from: 95 }),
    )

    expect(state.players.p1.positionSeconds).toBe(100)
    expect(state.players.p1.seekRequestId).toBe(2)
  })

  it('restarts the first item on previous, and steps back otherwise', () => {
    let state = open(freshState(), 'p1', [source('a'), source('b')])

    state = reducer(state, videoActions.previous({ playerId: 'p1' }))
    expect(state.players.p1.currentIndex).toBe(0)
    expect(state.players.p1.seekRequestId).toBe(2)

    state = run(state, videoActions.next({ playerId: 'p1' }), videoActions.previous({ playerId: 'p1' }))
    expect(state.players.p1.currentIndex).toBe(0)
  })

  it('closes one player without touching the others', () => {
    let state = open(open(freshState(), 'p1', [source('a')]), 'p2', [source('b')])

    state = reducer(state, videoActions.close({ playerId: 'p1' }))

    expect(Object.keys(state.players)).toEqual(['p2'])
  })

  it('ignores commands for a player that is gone', () => {
    const state = freshState()

    expect(reducer(state, videoActions.play({ playerId: 'nobody' }))).toEqual(state)
  })
})

describe('video reports', () => {
  it('records an error and stops buffering', () => {
    let state = open(freshState(), 'p1', [source('a')], { autoplay: true })

    state = run(
      state,
      videoActions.reportBuffering({ playerId: 'p1', buffering: true }),
      videoActions.reportError({ playerId: 'p1', message: 'decode failed' }),
    )

    expect(state.players.p1).toMatchObject({ status: VIDEO_STATUS.ERROR, buffering: false, lastError: 'decode failed' })
  })

  it('records the conversion a source plays from, and forgets it when the player moves on', () => {
    const stream = { method: 'audio' as const, reason: 'Converting audio', sessionPath: '/transcode/sessions/s1' }
    let state = open(freshState(), 'p1', [source('a'), source('b')], { autoplay: true })

    state = run(state, videoActions.reportStream({ playerId: 'p1', stream }))
    expect(state.players.p1.stream).toEqual(stream)

    state = run(state, videoActions.next({ playerId: 'p1' }))
    expect(state.players.p1.stream).toBeNull()
  })

  it("keeps the server's reason for a source nothing can play", () => {
    let state = open(freshState(), 'p1', [source('a')], { autoplay: true })

    state = run(
      state,
      videoActions.reportBuffering({ playerId: 'p1', buffering: true }),
      videoActions.reportUnplayable({ playerId: 'p1', reason: 'FFmpeg is not installed' }),
    )

    expect(state.players.p1).toMatchObject({ status: VIDEO_STATUS.UNPLAYABLE, buffering: false, lastError: 'FFmpeg is not installed' })
  })

  it('keeps commands and reports apart', () => {
    expect(Object.keys(videoCommands)).not.toContain('reportStatus')
    expect(Object.keys(videoReports).every((name) => name.startsWith('report'))).toBe(true)
  })
})

describe('video selectors', () => {
  it('finds the most recently focused player', () => {
    let state = open(open(freshState(), 'p1', [source('a')], { now: 1 }), 'p2', [source('b')], { now: 2 })

    state = reducer(state, videoActions.focus({ playerId: 'p1', now: 3 }))

    expect(videoSelectors.focusedPlayerId({ video: state })).toBe('p1')
    expect(videoSelectors.playerIds({ video: state })).toEqual(['p1', 'p2'])
  })
})
