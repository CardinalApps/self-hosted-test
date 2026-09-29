export const STORE_KEY = 'video' as const

export const VIDEO_STATUS = Object.freeze({
  PLAYING: 'playing',
  PAUSED: 'paused',
  ENDED: 'ended',
  ERROR: 'error',
  UNPLAYABLE: 'unplayable',
} as const)

export type VideoStatus = typeof VIDEO_STATUS[keyof typeof VIDEO_STATUS]

/* Where a player is on screen. A theater joins this list with the theater phase; until then every
   player outside of fullscreen is a picture-in-picture window. */
export const PRESENTATION = Object.freeze({
  PIP: 'pip',
  FULLSCREEN: 'fullscreen',
} as const)

export type Presentation = typeof PRESENTATION[keyof typeof PRESENTATION]

export const PIP_CORNER = Object.freeze({
  BOTTOM_LEFT: 'bl',
  BOTTOM_RIGHT: 'br',
  TOP_LEFT: 'tl',
  TOP_RIGHT: 'tr',
} as const)

export type PipCorner = typeof PIP_CORNER[keyof typeof PIP_CORNER]

// The order a new window looks for a free corner in
export const PIP_CORNER_ORDER: PipCorner[] = [
  PIP_CORNER.BOTTOM_LEFT,
  PIP_CORNER.BOTTOM_RIGHT,
  PIP_CORNER.TOP_LEFT,
  PIP_CORNER.TOP_RIGHT,
]

export const PIP_DEFAULT_WIDTH = 400
export const PIP_DEFAULT_HEIGHT = 225
export const PIP_MIN_WIDTH = 240
export const PIP_MIN_HEIGHT = 135

// A window never grows past one quadrant of the viewport, so four of them can tile it
export const PIP_MAX_VIEWPORT_FRACTION = 0.5

// The gap between a snapped window and the viewport's edges
export const PIP_EDGE_MARGIN = 16

// How far each extra window that shares a corner is nudged, so the one underneath still shows
export const PIP_CASCADE_OFFSET = 24

export const PROGRESS_REPORT_INTERVAL_MS = 10000

export const SEEK_STEP_SECONDS = 10
export const ARROW_SEEK_STEP_SECONDS = 5

export const DEFAULT_PLAYBACK_RATES = Object.freeze([0.5, 0.75, 1, 1.25, 1.5, 2])
