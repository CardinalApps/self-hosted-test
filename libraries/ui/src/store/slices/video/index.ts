import { createSelector, createSlice } from '@reduxjs/toolkit'
import type { PayloadAction } from '@reduxjs/toolkit'

import { globalActions } from '../../constants/actions'
import type {
  VideoSource,
  VideoSubtitleTrack,
} from '../../../components/features/VideoPlayer/types'

import {
  PIP_CORNER_ORDER,
  PIP_DEFAULT_HEIGHT,
  PIP_DEFAULT_WIDTH,
  PRESENTATION,
  STORE_KEY,
  VIDEO_STATUS,
} from './constants'
import type { PipCorner, Presentation, VideoStatus } from './constants'

/* Where a picture-in-picture window sits. A snapped window has a corner and no position of its own;
   a freeform one has no corner and remembers where it was dropped. Sizes are the viewer's choice,
   clamped against the viewport when drawn, so a window made on a big screen still fits a small one. */
export type PipPlacement = {
  corner: PipCorner | null,
  x: number,
  y: number,
  width: number,
  height: number,
}

/* How the current source is playing when it isn't its own file: the Media Server converting it,
   served as an HLS stream from a session that ends when the viewer leaves. */
export type VideoStream = {
  method: 'remux' | 'audio' | 'full',
  // One line from the server for a person: "Converting Dolby Digital Plus 5.1 audio to AAC stereo"
  reason: string,
  // The conversion's session, relative to /api/v1
  sessionPath: string,
}

export type VideoPlayerState = {
  id: string,
  queueId: string | null,
  sources: VideoSource[],
  currentIndex: number,
  status: VideoStatus,
  buffering: boolean,
  /* The last position the element reported, at the progress cadence rather than every frame.
     Views read the live position from the engine; this is for resuming, history and remotes. */
  positionSeconds: number,
  durationSeconds: number,
  /* Bumped by every seek command. The engine applies a seek when this changes, which is what
     separates "someone asked to jump" from "the element is reporting where it got to". */
  seekRequestId: number,
  volume: number,
  muted: boolean,
  rate: number,
  selectedSubtitleId: string | null,
  selectedAudioTrackId: string | null,
  presentation: Presentation,
  pip: PipPlacement,
  createdAt: number,
  focusedAt: number,
  playbackStartedAt: number | null,
  // The engine's error, or the server's reason for a source it can't convert
  lastError: string | null,
  stream: VideoStream | null,
}

/* What a new player inherits from the ones before it. These survive a reload; players do not. */
export type VideoPreferences = {
  volume: number,
  muted: boolean,
  rate: number,
  subtitleLanguage: string | null,
}

export type VideoSliceState = {
  players: Record<string, VideoPlayerState>,
  preferences: VideoPreferences,
}

const initialState: VideoSliceState = {
  players: {},
  preferences: {
    volume: 1,
    muted: false,
    rate: 1,
    subtitleLanguage: null,
  },
}

type PlayerPayload<T = object> = PayloadAction<{ playerId: string } & T>

export type OpenPayload = {
  playerId: string,
  queueId: string | null,
  sources: VideoSource[],
  startIndex?: number,
  autoplay?: boolean,
}

type Timed = { playerId: string, now: number }

/* Commands that record when they happened take the time as part of the action, so the reducers stay
   pure and a test can say what time it is. Callers leave it out and get the wall clock. */
const stamped = ({ playerId, now }: { playerId: string, now?: number }) => ({
  payload: { playerId, now: now ?? Date.now() },
})

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max)

// Where a source starts: its own resume point, or the top
const startOf = (source?: VideoSource) => Math.max(0, source?.resumeAtSeconds ?? 0)

// Moves a player to a source in its list, arming a seek so the engine lands on its resume point
const moveTo = (player: VideoPlayerState, index: number) => {
  player.currentIndex = index
  player.positionSeconds = startOf(player.sources[index])
  player.durationSeconds = player.sources[index]?.durationSeconds ?? 0
  player.buffering = false
  player.lastError = null
  player.stream = null
  player.seekRequestId += 1
}

const startPlaying = (player: VideoPlayerState, now: number) => {
  player.status = VIDEO_STATUS.PLAYING
  player.playbackStartedAt = now
}

// A command that asks a player to play is refused by a file the browser cannot decode
const canPlay = (player?: VideoPlayerState) => (
  !!player?.sources.length && player.status !== VIDEO_STATUS.UNPLAYABLE
)

// The subtitle to switch on for a new source, going by the language the viewer last picked
const subtitleFor = (source: VideoSource | undefined, language: string | null): string | null => {
  if (!source || !language) {
    return null
  }

  const match = source.subtitles.find((track) => track.kind === 'external' && !!track.src && track.language === language)

  return match?.id ?? null
}

// The first corner no other window has taken, or the first corner if they all have
const freeCorner = (players: VideoPlayerState[]): PipCorner => {
  const taken = new Set(players.map((player) => player.pip.corner))

  return PIP_CORNER_ORDER.find((corner) => !taken.has(corner)) ?? PIP_CORNER_ORDER[0]
}

const videoSlice = createSlice({
  name: STORE_KEY,
  initialState,
  reducers: {
    /**
     * Commands. Everything a control, a keypress, a remote or a theater can ask a player to do.
     */
    open: {
      reducer: (state, action: PayloadAction<OpenPayload & { now: number }>) => {
        const { playerId, queueId, sources, startIndex = 0, autoplay = true, now } = action.payload

        if (!sources.length) {
          return
        }

        const index = clamp(startIndex, 0, sources.length - 1)
        const { preferences } = state

        const player: VideoPlayerState = {
          id: playerId,
          queueId,
          sources,
          currentIndex: index,
          status: VIDEO_STATUS.PAUSED,
          buffering: false,
          positionSeconds: 0,
          durationSeconds: 0,
          seekRequestId: 0,
          volume: preferences.volume,
          muted: preferences.muted,
          rate: preferences.rate,
          selectedSubtitleId: subtitleFor(sources[index], preferences.subtitleLanguage),
          selectedAudioTrackId: null,
          presentation: PRESENTATION.PIP,
          pip: {
            corner: freeCorner(Object.values(state.players)),
            x: 0,
            y: 0,
            width: PIP_DEFAULT_WIDTH,
            height: PIP_DEFAULT_HEIGHT,
          },
          createdAt: now,
          focusedAt: now,
          playbackStartedAt: null,
          lastError: null,
          stream: null,
        }

        moveTo(player, index)

        if (autoplay) {
          startPlaying(player, now)
        }

        state.players[playerId] = player
      },
      prepare: (payload: OpenPayload & { now?: number }) => ({
        payload: { ...payload, now: payload.now ?? Date.now() },
      }),
    },
    play: {
      reducer: (state, action: PayloadAction<Timed>) => {
        const player = state.players[action.payload.playerId]

        if (!canPlay(player)) {
          return
        }

        // Playing a finished list starts it over rather than sitting on the last frame
        if (player.status === VIDEO_STATUS.ENDED) {
          moveTo(player, 0)
        }

        startPlaying(player, action.payload.now)
      },
      prepare: stamped,
    },
    pause: (state, action: PlayerPayload) => {
      const player = state.players[action.payload.playerId]

      if (canPlay(player) && player.status !== VIDEO_STATUS.ENDED) {
        player.status = VIDEO_STATUS.PAUSED
      }
    },
    togglePlay: {
      reducer: (state, action: PayloadAction<Timed>) => {
        const player = state.players[action.payload.playerId]

        if (!canPlay(player)) {
          return
        }

        if (player.status === VIDEO_STATUS.PLAYING) {
          player.status = VIDEO_STATUS.PAUSED

          return
        }

        if (player.status === VIDEO_STATUS.ENDED) {
          moveTo(player, 0)
        }

        startPlaying(player, action.payload.now)
      },
      prepare: stamped,
    },
    seekTo: (state, action: PlayerPayload<{ seconds: number }>) => {
      const player = state.players[action.payload.playerId]

      if (!player) {
        return
      }

      const max = player.durationSeconds > 0 ? player.durationSeconds : Number.MAX_SAFE_INTEGER

      player.positionSeconds = clamp(Number(action.payload.seconds) || 0, 0, max)
      player.seekRequestId += 1

      if (player.status === VIDEO_STATUS.ENDED) {
        player.status = VIDEO_STATUS.PAUSED
      }
    },
    /* Relative to the position the caller saw, because the store's own copy is only as fresh as the
       last progress report. A control reads the engine and says where it was. */
    seekBy: (state, action: PlayerPayload<{ seconds: number, from: number }>) => {
      const player = state.players[action.payload.playerId]

      if (!player) {
        return
      }

      const max = player.durationSeconds > 0 ? player.durationSeconds : Number.MAX_SAFE_INTEGER
      const from = Number.isFinite(action.payload.from) ? action.payload.from : player.positionSeconds

      player.positionSeconds = clamp(from + (Number(action.payload.seconds) || 0), 0, max)
      player.seekRequestId += 1

      if (player.status === VIDEO_STATUS.ENDED) {
        player.status = VIDEO_STATUS.PAUSED
      }
    },
    next: {
      reducer: (state, action: PayloadAction<Timed>) => {
        const player = state.players[action.payload.playerId]

        if (!player) {
          return
        }

        if (player.currentIndex >= player.sources.length - 1) {
          player.status = VIDEO_STATUS.ENDED

          return
        }

        moveTo(player, player.currentIndex + 1)
        player.selectedSubtitleId = subtitleFor(player.sources[player.currentIndex], state.preferences.subtitleLanguage)
        startPlaying(player, action.payload.now)
      },
      prepare: stamped,
    },
    previous: {
      reducer: (state, action: PayloadAction<Timed>) => {
        const player = state.players[action.payload.playerId]

        if (!player) {
          return
        }

        if (player.currentIndex <= 0) {
          player.positionSeconds = 0
          player.seekRequestId += 1

          return
        }

        moveTo(player, player.currentIndex - 1)
        player.selectedSubtitleId = subtitleFor(player.sources[player.currentIndex], state.preferences.subtitleLanguage)
        startPlaying(player, action.payload.now)
      },
      prepare: stamped,
    },
    selectSubtitle: (state, action: PlayerPayload<{ subtitleId: string | null }>) => {
      const player = state.players[action.payload.playerId]

      if (!player) {
        return
      }

      const track = player.sources[player.currentIndex]?.subtitles.find((item) => item.id === action.payload.subtitleId)

      player.selectedSubtitleId = track ? track.id : null
      state.preferences.subtitleLanguage = track?.language ?? null
    },
    selectAudioTrack: (state, action: PlayerPayload<{ audioTrackId: string | null }>) => {
      const player = state.players[action.payload.playerId]

      if (player) {
        player.selectedAudioTrackId = action.payload.audioTrackId
      }
    },
    // Raising the volume off zero also unmutes, the way every volume slider behaves
    setVolume: (state, action: PlayerPayload<{ volume: number }>) => {
      const player = state.players[action.payload.playerId]

      if (!player) {
        return
      }

      player.volume = clamp(Number(action.payload.volume) || 0, 0, 1)
      state.preferences.volume = player.volume

      if (player.volume > 0) {
        player.muted = false
        state.preferences.muted = false
      }
    },
    setMuted: (state, action: PlayerPayload<{ muted: boolean }>) => {
      const player = state.players[action.payload.playerId]

      if (player) {
        player.muted = action.payload.muted
        state.preferences.muted = action.payload.muted
      }
    },
    setRate: (state, action: PlayerPayload<{ rate: number }>) => {
      const player = state.players[action.payload.playerId]

      if (player) {
        player.rate = clamp(Number(action.payload.rate) || 1, 0.25, 4)
        state.preferences.rate = player.rate
      }
    },
    setPresentation: (state, action: PlayerPayload<{ presentation: Presentation }>) => {
      const player = state.players[action.payload.playerId]

      if (player) {
        player.presentation = action.payload.presentation
      }
    },
    place: (state, action: PlayerPayload<{ placement: PipPlacement }>) => {
      const player = state.players[action.payload.playerId]

      if (player) {
        player.pip = action.payload.placement
      }
    },
    focus: {
      reducer: (state, action: PayloadAction<Timed>) => {
        const player = state.players[action.payload.playerId]

        if (player) {
          player.focusedAt = action.payload.now
        }
      },
      prepare: stamped,
    },
    close: (state, action: PlayerPayload) => {
      delete state.players[action.payload.playerId]
    },
    closeAll: (state) => {
      state.players = {}
    },

    /**
     * Reports. Only the driver dispatches these; they say what is, never what should be.
     */
    reportStatus: (state, action: PlayerPayload<{ status: VideoStatus }>) => {
      const player = state.players[action.payload.playerId]

      if (!player) {
        return
      }

      player.status = action.payload.status

      if (action.payload.status !== VIDEO_STATUS.ERROR) {
        player.lastError = null
      }
    },
    reportBuffering: (state, action: PlayerPayload<{ buffering: boolean }>) => {
      const player = state.players[action.payload.playerId]

      if (player) {
        player.buffering = action.payload.buffering
      }
    },
    reportPosition: (state, action: PlayerPayload<{ seconds: number }>) => {
      const player = state.players[action.payload.playerId]

      if (player) {
        player.positionSeconds = Math.max(0, Number(action.payload.seconds) || 0)
      }
    },
    reportDuration: (state, action: PlayerPayload<{ seconds: number }>) => {
      const player = state.players[action.payload.playerId]

      if (player) {
        player.durationSeconds = Math.max(0, Number(action.payload.seconds) || 0)
      }
    },
    reportError: (state, action: PlayerPayload<{ message: string }>) => {
      const player = state.players[action.payload.playerId]

      if (player) {
        player.status = VIDEO_STATUS.ERROR
        player.buffering = false
        player.lastError = action.payload.message
      }
    },
    // The current source is playing from the server's conversion of it
    reportStream: (state, action: PlayerPayload<{ stream: VideoStream }>) => {
      const player = state.players[action.payload.playerId]

      if (player) {
        player.stream = action.payload.stream
      }
    },
    // The browser can't play the current source, and the server said why it can't convert it
    reportUnplayable: (state, action: PlayerPayload<{ reason: string }>) => {
      const player = state.players[action.payload.playerId]

      if (player) {
        player.status = VIDEO_STATUS.UNPLAYABLE
        player.buffering = false
        player.stream = null
        player.lastError = action.payload.reason || null
      }
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(globalActions.RESET, () => {
        return { ...initialState }
      })
  },
  selectors: {
    players: (state) => state.players,
    preferences: (state) => state.preferences,
  },
})

type WithVideo = { [STORE_KEY]: VideoSliceState }

const selectPlayers = (state: WithVideo) => state[STORE_KEY].players

const selectPlayer = (state: WithVideo, playerId: string): VideoPlayerState | undefined => (
  state[STORE_KEY].players[playerId]
)

// Oldest first, which is the order windows are stacked in before focus reorders them
const selectPlayerList = createSelector(
  [selectPlayers],
  (players) => Object.values(players).sort((a, b) => a.createdAt - b.createdAt),
)

// Ids only, so a view that lists windows is not re-rendered by every report a player makes
const selectPlayerIds = createSelector(
  [selectPlayerList],
  (players) => players.map((player) => player.id),
  { memoizeOptions: { resultEqualityCheck: (a: string[], b: string[]) => a.join() === b.join() } },
)

// The player keyboard shortcuts, media keys and the OS's now-playing panel act on
const selectFocusedPlayerId = (state: WithVideo): string | null => {
  let focused: VideoPlayerState | null = null

  Object.values(state[STORE_KEY].players).forEach((player) => {
    if (!focused || player.focusedAt > focused.focusedAt) {
      focused = player
    }
  })

  return (focused as VideoPlayerState | null)?.id ?? null
}

const selectCurrentSource = (state: WithVideo, playerId: string): VideoSource | null => {
  const player = selectPlayer(state, playerId)

  return player?.sources[player.currentIndex] ?? null
}

// The subtitle tracks the element can show, and the ones that exist but cannot be shown yet
const selectSubtitles = (state: WithVideo, playerId: string): VideoSubtitleTrack[] => (
  selectCurrentSource(state, playerId)?.subtitles ?? []
)

export const videoSelectors = {
  ...videoSlice.selectors,
  player: selectPlayer,
  playerList: selectPlayerList,
  playerIds: selectPlayerIds,
  focusedPlayerId: selectFocusedPlayerId,
  currentSource: selectCurrentSource,
  subtitles: selectSubtitles,
}

export const videoActions = videoSlice.actions

/* The two halves of the action list, kept apart so that a dispatcher that is not the driver - a
   remote, or a theater's server over the events channel - can be given the commands only. */
export const videoCommands = {
  open: videoActions.open,
  play: videoActions.play,
  pause: videoActions.pause,
  togglePlay: videoActions.togglePlay,
  seekTo: videoActions.seekTo,
  seekBy: videoActions.seekBy,
  next: videoActions.next,
  previous: videoActions.previous,
  selectSubtitle: videoActions.selectSubtitle,
  selectAudioTrack: videoActions.selectAudioTrack,
  setVolume: videoActions.setVolume,
  setMuted: videoActions.setMuted,
  setRate: videoActions.setRate,
  setPresentation: videoActions.setPresentation,
  place: videoActions.place,
  focus: videoActions.focus,
  close: videoActions.close,
  closeAll: videoActions.closeAll,
}

export const videoReports = {
  reportStatus: videoActions.reportStatus,
  reportBuffering: videoActions.reportBuffering,
  reportPosition: videoActions.reportPosition,
  reportDuration: videoActions.reportDuration,
  reportError: videoActions.reportError,
  reportStream: videoActions.reportStream,
  reportUnplayable: videoActions.reportUnplayable,
}

export * from './constants'

export default videoSlice
