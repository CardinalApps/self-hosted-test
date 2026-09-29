import {
  PIP_CASCADE_OFFSET,
  PIP_CORNER,
  PIP_EDGE_MARGIN,
  PIP_MAX_VIEWPORT_FRACTION,
  PIP_MIN_HEIGHT,
  PIP_MIN_WIDTH,
} from '../../../store/slices/video/constants'

import type { PipCorner } from '../../../store/slices/video/constants'
import type { PipPlacement } from '../../../store/slices/video'

export type Viewport = { width: number, height: number }

export type Rect = { left: number, top: number, width: number, height: number }

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), Math.max(min, max))

const isLeft = (corner: PipCorner) => corner === PIP_CORNER.TOP_LEFT || corner === PIP_CORNER.BOTTOM_LEFT
const isTop = (corner: PipCorner) => corner === PIP_CORNER.TOP_LEFT || corner === PIP_CORNER.TOP_RIGHT

const cornerOf = (left: boolean, top: boolean): PipCorner => {
  if (top) {
    return left ? PIP_CORNER.TOP_LEFT : PIP_CORNER.TOP_RIGHT
  }

  return left ? PIP_CORNER.BOTTOM_LEFT : PIP_CORNER.BOTTOM_RIGHT
}

// A window is never smaller than the controls need, nor bigger than one quadrant of the viewport
export const clampSize = (width: number, height: number, viewport: Viewport) => ({
  width: clamp(width, PIP_MIN_WIDTH, viewport.width * PIP_MAX_VIEWPORT_FRACTION),
  height: clamp(height, PIP_MIN_HEIGHT, viewport.height * PIP_MAX_VIEWPORT_FRACTION),
})

/* A snapped window's rectangle. Windows sharing a corner are nudged towards the middle of the screen
   one step each, so the one underneath is still there to grab. */
export const cornerRect = (corner: PipCorner, placement: PipPlacement, viewport: Viewport, cascade = 0): Rect => {
  const { width, height } = clampSize(placement.width, placement.height, viewport)
  const nudge = cascade * PIP_CASCADE_OFFSET
  const left = isLeft(corner)
    ? PIP_EDGE_MARGIN + nudge
    : viewport.width - PIP_EDGE_MARGIN - width - nudge
  const top = isTop(corner)
    ? PIP_EDGE_MARGIN + nudge
    : viewport.height - PIP_EDGE_MARGIN - height - nudge

  return { left, top, width, height }
}

// A freeform window's rectangle: where it was left, kept on screen when the viewport shrinks
export const freeformRect = (placement: PipPlacement, viewport: Viewport): Rect => {
  const { width, height } = clampSize(placement.width, placement.height, viewport)

  return {
    left: clamp(placement.x, 0, viewport.width - width),
    top: clamp(placement.y, 0, viewport.height - height),
    width,
    height,
  }
}

// The corner a window goes to when it is let go of: whichever quadrant its middle is in
export const nearestCorner = (rect: Rect, viewport: Viewport): PipCorner => (
  cornerOf(rect.left + rect.width / 2 < viewport.width / 2, rect.top + rect.height / 2 < viewport.height / 2)
)

/* The window's corner that faces the middle of the screen, where its resize handle goes. Resizing
   from there keeps the window's outer corner where it is, which is what keeps a snapped window in
   its corner as it grows. */
export const innerCorner = (rect: Rect, viewport: Viewport): PipCorner => {
  const outer = nearestCorner(rect, viewport)

  return cornerOf(!isLeft(outer), !isTop(outer))
}

// A rectangle resized by dragging its `handle` corner, with the opposite corner held still
export const resizeRect = (start: Rect, handle: PipCorner, dx: number, dy: number, viewport: Viewport): Rect => {
  const width = isLeft(handle) ? start.width - dx : start.width + dx
  const height = isTop(handle) ? start.height - dy : start.height + dy
  const size = clampSize(width, height, viewport)

  return {
    left: isLeft(handle) ? start.left + start.width - size.width : start.left,
    top: isTop(handle) ? start.top + start.height - size.height : start.top,
    width: size.width,
    height: size.height,
  }
}

// What a window's rectangle is stored as once a drag or a resize ends
export const placementFor = (rect: Rect, viewport: Viewport, freeform: boolean): PipPlacement => ({
  corner: freeform ? null : nearestCorner(rect, viewport),
  x: Math.round(rect.left),
  y: Math.round(rect.top),
  width: Math.round(rect.width),
  height: Math.round(rect.height),
})

/* Where a window is drawn. A window left freeform is snapped to the nearest corner once freeform is
   switched off, and a snapped one stays where its corner puts it when freeform is switched on. */
export const rectFor = (placement: PipPlacement, viewport: Viewport, freeform: boolean, cascade = 0): Rect => {
  if (freeform && placement.corner === null) {
    return freeformRect(placement, viewport)
  }

  const corner = placement.corner ?? nearestCorner(freeformRect(placement, viewport), viewport)

  return cornerRect(corner, placement, viewport, cascade)
}
