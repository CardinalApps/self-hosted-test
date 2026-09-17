import { createSelector, createSlice } from '@reduxjs/toolkit'
import type { PayloadAction } from '@reduxjs/toolkit'

import { globalActions } from '../../constants/actions'
import type {
  VideoSource,
  VideoSubtitleTrack,
} from '../../../components/features/VideoPlayer/types'

import { STORE_KEY, LAYER_MODE, VIDEO_STATUS } from './constants'
import type { LayerMode, VideoStatus } from './constants'

/* "Be at position X at wall time T": an instruction from whoever owns the clock (a theater's
   server today, nothing at all for one viewer). The player measures itself against it. */
export type VideoClockTarget = {
  targetPositionSeconds: number,
  targetWallTimeMs: number,
}

export type VideoPlayerSliceState = {
  sources: VideoSource[],
  currentIndex: number,
  status: VideoStatus,
  positionSeconds: number,
  durationSeconds: number,
  volume: number,
  muted: boolean,
  playbackRate: number,
  selectedSubtitleId: string | null,
  selectedAudioTrackId: string | null,
  layerMode: LayerMode,
  drift: VideoClockTarget | null,
  driftSeconds: number | null,
  lastError: string | null,
  /* Bumped by every seek command. The element applies a seek when this changes, which is what
     separates "someone asked to jump" from "the element is reporting where it got to". */
  seekRequestId: number,
}

const initialState: VideoPlayerSliceState = {
  sources: [],
  currentIndex: 0,
  status: VIDEO_STATUS.IDLE,
  positionSeconds: 0,
  durationSeconds: 0,
  volume: 1,
  muted: false,
  playbackRate: 1,
  selectedSubtitleId: null,
  selectedAudioTrackId: null,
  layerMode: LAYER_MODE.HIDDEN,
  drift: null,
  driftSeconds: null,
  lastError: null,
  seekRequestId: 0,
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max)

/* Memoized because both halves build a new array, and three components read them on every frame
   the element reports a position from. */
const subtitlesOfCurrent = (state: VideoPlayerSliceState) => state.sources[state.currentIndex]?.subtitles

const selectExternalSubtitles = createSelector(
  [subtitlesOfCurrent],
  (subtitles): VideoSubtitleTrack[] => subtitles?.filter((track) => track.kind === 'external' && !!track.src) ?? [],
)

const selectEmbeddedSubtitles = createSelector(
  [subtitlesOfCurrent],
  (subtitles): VideoSubtitleTrack[] => subtitles?.filter((track) => track.kind !== 'external' || !track.src) ?? [],
)

// Where a source starts: its own resume point, or the top
const startOf = (source?: VideoSource) => Math.max(0, source?.resumeAtSeconds ?? 0)

// Moves to a source in the list, arming a seek so the element lands on its resume point
const moveTo = (state: VideoPlayerSliceState, index: number) => {
  state.currentIndex = index
  state.positionSeconds = startOf(state.sources[index])
  state.durationSeconds = state.sources[index]?.durationSeconds ?? 0
  state.driftSeconds = null
  state.lastError = null
  state.seekRequestId += 1
}

const videoPlayerSlice = createSlice({
  name: STORE_KEY,
  initialState,
  reducers: {
    /**
     * Commands. Everything a control, a remote or a theater's server can ask the player to do.
     */
    loadSources: (state, action: PayloadAction<{ sources: VideoSource[], startIndex?: number, autoplay?: boolean }>) => {
      const { sources, startIndex = 0, autoplay = false } = action.payload

      state.sources = sources
      state.drift = null

      if (!sources.length) {
        state.currentIndex = 0
        state.status = VIDEO_STATUS.IDLE
        state.positionSeconds = 0
        state.durationSeconds = 0

        return
      }

      moveTo(state, clamp(startIndex, 0, sources.length - 1))
      state.status = autoplay ? VIDEO_STATUS.PLAYING : VIDEO_STATUS.PAUSED

      if (state.layerMode === LAYER_MODE.HIDDEN) {
        state.layerMode = LAYER_MODE.PIP
      }
    },
    play: (state) => {
      if (!state.sources.length) {
        return
      }

      // Playing a finished list starts it over rather than sitting on the last frame
      if (state.status === VIDEO_STATUS.ENDED) {
        moveTo(state, 0)
      }

      if (state.status !== VIDEO_STATUS.UNPLAYABLE) {
        state.status = VIDEO_STATUS.PLAYING
      }
    },
    pause: (state) => {
      if (state.sources.length && state.status !== VIDEO_STATUS.UNPLAYABLE) {
        state.status = VIDEO_STATUS.PAUSED
      }
    },
    togglePlay: (state) => {
      if (!state.sources.length || state.status === VIDEO_STATUS.UNPLAYABLE) {
        return
      }

      if (state.status === VIDEO_STATUS.PLAYING) {
        state.status = VIDEO_STATUS.PAUSED
      } else if (state.status === VIDEO_STATUS.ENDED) {
        moveTo(state, 0)
        state.status = VIDEO_STATUS.PLAYING
      } else {
        state.status = VIDEO_STATUS.PLAYING
      }
    },
    seekTo: (state, action: PayloadAction<number>) => {
      const max = state.durationSeconds > 0 ? state.durationSeconds : Number.MAX_SAFE_INTEGER

      state.positionSeconds = clamp(Number(action.payload) || 0, 0, max)
      state.seekRequestId += 1

      if (state.status === VIDEO_STATUS.ENDED) {
        state.status = VIDEO_STATUS.PAUSED
      }
    },
    seekBy: (state, action: PayloadAction<number>) => {
      const max = state.durationSeconds > 0 ? state.durationSeconds : Number.MAX_SAFE_INTEGER

      state.positionSeconds = clamp(state.positionSeconds + (Number(action.payload) || 0), 0, max)
      state.seekRequestId += 1

      if (state.status === VIDEO_STATUS.ENDED) {
        state.status = VIDEO_STATUS.PAUSED
      }
    },
    next: (state) => {
      if (state.currentIndex >= state.sources.length - 1) {
        state.status = VIDEO_STATUS.ENDED

        return
      }

      moveTo(state, state.currentIndex + 1)
      state.status = VIDEO_STATUS.PLAYING
    },
    previous: (state) => {
      if (state.currentIndex <= 0) {
        state.positionSeconds = 0
        state.seekRequestId += 1

        return
      }

      moveTo(state, state.currentIndex - 1)
      state.status = VIDEO_STATUS.PLAYING
    },
    selectSubtitle: (state, action: PayloadAction<string | null>) => {
      state.selectedSubtitleId = action.payload
    },
    selectAudioTrack: (state, action: PayloadAction<string | null>) => {
      state.selectedAudioTrackId = action.payload
    },
    // Raising the volume off zero also unmutes, the way every volume slider behaves
    setVolume: (state, action: PayloadAction<number>) => {
      state.volume = clamp(Number(action.payload) || 0, 0, 1)

      if (state.volume > 0) {
        state.muted = false
      }
    },
    setMuted: (state, action: PayloadAction<boolean>) => {
      state.muted = action.payload
    },
    setPlaybackRate: (state, action: PayloadAction<number>) => {
      state.playbackRate = clamp(Number(action.payload) || 1, 0.25, 4)
    },
    setLayerMode: (state, action: PayloadAction<LayerMode>) => {
      state.layerMode = action.payload
    },
    close: (state) => {
      state.sources = []
      state.currentIndex = 0
      state.status = VIDEO_STATUS.IDLE
      state.positionSeconds = 0
      state.durationSeconds = 0
      state.layerMode = LAYER_MODE.HIDDEN
      state.drift = null
      state.driftSeconds = null
      state.lastError = null
    },
    syncTo: (state, action: PayloadAction<{ positionSeconds: number, atWallTimeMs: number }>) => {
      state.drift = {
        targetPositionSeconds: Math.max(0, Number(action.payload.positionSeconds) || 0),
        targetWallTimeMs: Number(action.payload.atWallTimeMs) || 0,
      }
    },
    clearSync: (state) => {
      state.drift = null
      state.driftSeconds = null
    },

    /**
     * Reports. Only the element dispatches these; they say what is, never what should be.
     */
    reportPosition: (state, action: PayloadAction<number>) => {
      state.positionSeconds = Math.max(0, Number(action.payload) || 0)
    },
    reportDuration: (state, action: PayloadAction<number>) => {
      state.durationSeconds = Math.max(0, Number(action.payload) || 0)
    },
    reportStatus: (state, action: PayloadAction<VideoStatus>) => {
      state.status = action.payload

      if (action.payload !== VIDEO_STATUS.ERROR) {
        state.lastError = null
      }
    },
    reportError: (state, action: PayloadAction<string>) => {
      state.status = VIDEO_STATUS.ERROR
      state.lastError = action.payload
    },
    reportDrift: (state, action: PayloadAction<number>) => {
      state.driftSeconds = Number(action.payload) || 0
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(globalActions.RESET, () => {
        return { ...initialState }
      })
  },
  selectors: {
    sources: (state) => state.sources,
    currentIndex: (state) => state.currentIndex,
    currentSource: (state): VideoSource | null => state.sources[state.currentIndex] ?? null,
    status: (state) => state.status,
    isPlaying: (state) => state.status === VIDEO_STATUS.PLAYING,
    isUnplayable: (state) => state.status === VIDEO_STATUS.UNPLAYABLE,
    positionSeconds: (state) => state.positionSeconds,
    durationSeconds: (state) => state.durationSeconds,
    volume: (state) => state.volume,
    muted: (state) => state.muted,
    playbackRate: (state) => state.playbackRate,
    selectedSubtitleId: (state) => state.selectedSubtitleId,
    selectedAudioTrackId: (state) => state.selectedAudioTrackId,
    layerMode: (state) => state.layerMode,
    isOpen: (state) => state.layerMode !== LAYER_MODE.HIDDEN && state.sources.length > 0,
    drift: (state) => state.drift,
    driftSeconds: (state) => state.driftSeconds,
    lastError: (state) => state.lastError,
    seekRequestId: (state) => state.seekRequestId,
    hasNext: (state) => state.currentIndex < state.sources.length - 1,
    hasPrevious: (state) => state.currentIndex > 0,
    externalSubtitles: selectExternalSubtitles,
    embeddedSubtitles: selectEmbeddedSubtitles,
  },
})

export * from './constants'

export const videoPlayerSelectors = videoPlayerSlice.selectors
export const videoPlayerActions = videoPlayerSlice.actions

/* The two halves of the action list, kept apart so that a dispatcher that is not the element -
   a remote, or a theater's server over the events channel - can be given the commands only. */
export const videoPlayerCommands = {
  loadSources: videoPlayerActions.loadSources,
  play: videoPlayerActions.play,
  pause: videoPlayerActions.pause,
  togglePlay: videoPlayerActions.togglePlay,
  seekTo: videoPlayerActions.seekTo,
  seekBy: videoPlayerActions.seekBy,
  next: videoPlayerActions.next,
  previous: videoPlayerActions.previous,
  selectSubtitle: videoPlayerActions.selectSubtitle,
  selectAudioTrack: videoPlayerActions.selectAudioTrack,
  setVolume: videoPlayerActions.setVolume,
  setMuted: videoPlayerActions.setMuted,
  setPlaybackRate: videoPlayerActions.setPlaybackRate,
  setLayerMode: videoPlayerActions.setLayerMode,
  close: videoPlayerActions.close,
  syncTo: videoPlayerActions.syncTo,
  clearSync: videoPlayerActions.clearSync,
}

export const videoPlayerReports = {
  reportPosition: videoPlayerActions.reportPosition,
  reportDuration: videoPlayerActions.reportDuration,
  reportStatus: videoPlayerActions.reportStatus,
  reportError: videoPlayerActions.reportError,
  reportDrift: videoPlayerActions.reportDrift,
}

export default videoPlayerSlice
