import { describe, it, expect } from 'vitest'

import videoPlayerSlice, { videoPlayerActions, videoPlayerCommands, videoPlayerReports } from './index'
import { LAYER_MODE, VIDEO_STATUS } from './constants'
import type { VideoSource } from '../../../components/features/VideoPlayer/types'

const reducer = videoPlayerSlice.reducer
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

const loaded = (sources: VideoSource[], autoplay = false) => reducer(
  freshState(),
  videoPlayerActions.loadSources({ sources, autoplay }),
)

describe('videoPlayer commands', () => {
  it('loads an ordered list and opens the floating layer', () => {
    const state = loaded([source('a'), source('b')], true)

    expect(state.sources).toHaveLength(2)
    expect(state.currentIndex).toBe(0)
    expect(state.status).toBe(VIDEO_STATUS.PLAYING)
    expect(state.layerMode).toBe(LAYER_MODE.PIP)
  })

  it('starts a source at its resume point and arms a seek for it', () => {
    const state = loaded([source('a', { resumeAtSeconds: 610 })])

    expect(state.positionSeconds).toBe(610)
    expect(state.seekRequestId).toBe(1)
  })

  it('loads nothing without leaving a stale source behind', () => {
    const state = reducer(loaded([source('a')]), videoPlayerActions.loadSources({ sources: [] }))

    expect(state.sources).toEqual([])
    expect(state.status).toBe(VIDEO_STATUS.IDLE)
  })

  it('toggles play both ways', () => {
    const playing = reducer(loaded([source('a')], true), videoPlayerActions.togglePlay())
    const again = reducer(playing, videoPlayerActions.togglePlay())

    expect(playing.status).toBe(VIDEO_STATUS.PAUSED)
    expect(again.status).toBe(VIDEO_STATUS.PLAYING)
  })

  it('refuses to play a file the browser cannot decode', () => {
    const unplayable = reducer(loaded([source('a')]), videoPlayerActions.reportStatus(VIDEO_STATUS.UNPLAYABLE))
    const state = reducer(unplayable, videoPlayerActions.play())

    expect(state.status).toBe(VIDEO_STATUS.UNPLAYABLE)
  })

  it('bumps the seek id on a seek so the element can tell it from a position report', () => {
    const state = reducer(loaded([source('a', { durationSeconds: 100 })]), videoPlayerActions.seekTo(42))

    expect(state.positionSeconds).toBe(42)
    expect(state.seekRequestId).toBe(2)
  })

  it('clamps a seek to the known duration', () => {
    const start = loaded([source('a', { durationSeconds: 100 })])

    expect(reducer(start, videoPlayerActions.seekTo(5000)).positionSeconds).toBe(100)
    expect(reducer(start, videoPlayerActions.seekBy(-30)).positionSeconds).toBe(0)
  })

  it('walks the list forward and back', () => {
    const second = reducer(loaded([source('a'), source('b')], true), videoPlayerActions.next())
    const back = reducer(second, videoPlayerActions.previous())

    expect(second.currentIndex).toBe(1)
    expect(back.currentIndex).toBe(0)
  })

  it('ends the list rather than wrapping', () => {
    const state = reducer(loaded([source('a')], true), videoPlayerActions.next())

    expect(state.status).toBe(VIDEO_STATUS.ENDED)
    expect(state.currentIndex).toBe(0)
  })

  it('restarts a finished list when play is pressed again', () => {
    const ended = reducer(loaded([source('a')], true), videoPlayerActions.next())
    const state = reducer(ended, videoPlayerActions.play())

    expect(state.status).toBe(VIDEO_STATUS.PLAYING)
    expect(state.positionSeconds).toBe(0)
  })

  it('previous restarts the first source instead of falling off the front', () => {
    const state = reducer(reducer(loaded([source('a')]), videoPlayerActions.seekTo(30)), videoPlayerActions.previous())

    expect(state.currentIndex).toBe(0)
    expect(state.positionSeconds).toBe(0)
  })

  it('unmutes when the volume is raised off zero', () => {
    const muted = reducer(freshState(), videoPlayerActions.setMuted(true))
    const state = reducer(muted, videoPlayerActions.setVolume(0.4))

    expect(state.volume).toBe(0.4)
    expect(state.muted).toBe(false)
  })

  it('takes a clock instruction without touching the position', () => {
    const state = reducer(loaded([source('a')]), videoPlayerActions.syncTo({ positionSeconds: 90, atWallTimeMs: 1000 }))

    expect(state.drift).toEqual({ targetPositionSeconds: 90, targetWallTimeMs: 1000 })
    expect(state.positionSeconds).toBe(0)
  })

  it('drops the clock instruction and the measurement together', () => {
    const synced = reducer(loaded([source('a')]), videoPlayerActions.syncTo({ positionSeconds: 90, atWallTimeMs: 1000 }))
    const drifted = reducer(synced, videoPlayerActions.reportDrift(2.2))
    const state = reducer(drifted, videoPlayerActions.clearSync())

    expect(drifted.driftSeconds).toBe(2.2)
    expect(state.drift).toBeNull()
    expect(state.driftSeconds).toBeNull()
  })

  // Closing is not a factory reset: the viewer keeps the volume and the subtitle they picked
  it('closing empties the player but keeps the viewer preferences', () => {
    const playing = reducer(loaded([source('a')], true), videoPlayerActions.setVolume(0.2))
    const withSubtitle = reducer(playing, videoPlayerActions.selectSubtitle('sub-1'))
    const state = reducer(withSubtitle, videoPlayerActions.close())

    expect(state.sources).toEqual([])
    expect(state.layerMode).toBe(LAYER_MODE.HIDDEN)
    expect(state.status).toBe(VIDEO_STATUS.IDLE)
    expect(state.volume).toBe(0.2)
    expect(state.selectedSubtitleId).toBe('sub-1')
  })
})

describe('videoPlayer reports', () => {
  it('a position report does not read as a seek', () => {
    const start = loaded([source('a')])
    const state = reducer(start, videoPlayerActions.reportPosition(12))

    expect(state.positionSeconds).toBe(12)
    expect(state.seekRequestId).toBe(start.seekRequestId)
  })

  it('an error is remembered until the next status says otherwise', () => {
    const errored = reducer(loaded([source('a')]), videoPlayerActions.reportError('decode failed'))
    const recovered = reducer(errored, videoPlayerActions.reportStatus(VIDEO_STATUS.PLAYING))

    expect(errored.status).toBe(VIDEO_STATUS.ERROR)
    expect(errored.lastError).toBe('decode failed')
    expect(recovered.lastError).toBeNull()
  })
})

describe('videoPlayer selectors', () => {
  it('reads the current source and the ends of the list', () => {
    const state = { videoPlayer: reducer(loaded([source('a'), source('b')]), videoPlayerActions.next()) }

    expect(videoPlayerSlice.selectors.currentSource(state).videoId).toBe('b')
    expect(videoPlayerSlice.selectors.hasNext(state)).toBe(false)
    expect(videoPlayerSlice.selectors.hasPrevious(state)).toBe(true)
  })

  it('splits subtitle tracks into the ones that can be shown and the ones that cannot', () => {
    const withTracks = loaded([source('a', {
      subtitles: [
        { id: 'ext', label: 'English', kind: 'external', src: '/subs/en.vtt' },
        { id: 'emb', label: 'French', kind: 'embedded' },
      ],
    })])
    const state = { videoPlayer: withTracks }

    expect(videoPlayerSlice.selectors.externalSubtitles(state).map((track) => track.id)).toEqual(['ext'])
    expect(videoPlayerSlice.selectors.embeddedSubtitles(state).map((track) => track.id)).toEqual(['emb'])
  })
})

// A server dispatcher is handed the commands and nothing else, so the split has to be real
describe('videoPlayer action groups', () => {
  it('keeps commands and reports apart', () => {
    expect(Object.keys(videoPlayerCommands).some((name) => name.startsWith('report'))).toBe(false)
    expect(Object.keys(videoPlayerReports).every((name) => name.startsWith('report'))).toBe(true)
    expect(Object.keys(videoPlayerCommands).length + Object.keys(videoPlayerReports).length)
      .toBe(Object.keys(videoPlayerActions).length)
  })
})
