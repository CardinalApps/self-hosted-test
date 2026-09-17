export const STORE_KEY = 'videoPlayer' as const

export const VIDEO_STATUS = Object.freeze({
  IDLE: 'idle',
  LOADING: 'loading',
  PLAYING: 'playing',
  PAUSED: 'paused',
  ENDED: 'ended',
  ERROR: 'error',
  UNPLAYABLE: 'unplayable',
} as const)

export type VideoStatus = typeof VIDEO_STATUS[keyof typeof VIDEO_STATUS]

/* How the player sits over the app: a small floating window, the whole viewport, or the browser's
   own fullscreen. Hidden is the closed player, which keeps nothing but the user's preferences. */
export const LAYER_MODE = Object.freeze({
  HIDDEN: 'hidden',
  PIP: 'pip',
  EXPANDED: 'expanded',
  FULLSCREEN: 'fullscreen',
} as const)

export type LayerMode = typeof LAYER_MODE[keyof typeof LAYER_MODE]

// How far the element may drift from the clock it was given before it snaps back instead of coasting
export const DRIFT_TOLERANCE_SECONDS = 1.5

export const PROGRESS_REPORT_INTERVAL_MS = 10000

export const SEEK_STEP_SECONDS = 10
export const ARROW_SEEK_STEP_SECONDS = 5

export const DEFAULT_PLAYBACK_RATES = Object.freeze([0.5, 0.75, 1, 1.25, 1.5, 2])
