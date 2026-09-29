import { describe, it, expect } from 'vitest'

import { PIP_CORNER, PIP_EDGE_MARGIN, PIP_MIN_WIDTH } from '../../../store/slices/video/constants'
import {
  clampSize,
  cornerRect,
  innerCorner,
  nearestCorner,
  placementFor,
  rectFor,
  resizeRect,
} from './pipGeometry'

const viewport = { width: 1600, height: 1000 }
const placement = { corner: PIP_CORNER.BOTTOM_LEFT, x: 0, y: 0, width: 400, height: 225 }

describe('pip geometry', () => {
  it('never lets a window grow past one quadrant of the viewport, or shrink past the controls', () => {
    expect(clampSize(2000, 2000, viewport)).toEqual({ width: 800, height: 500 })
    expect(clampSize(10, 10, viewport).width).toBe(PIP_MIN_WIDTH)
  })

  it('tiles the viewport with four max-size windows, one per corner', () => {
    const big = { ...placement, width: 5000, height: 5000 }
    const rects = [PIP_CORNER.TOP_LEFT, PIP_CORNER.TOP_RIGHT, PIP_CORNER.BOTTOM_LEFT, PIP_CORNER.BOTTOM_RIGHT]
      .map((corner) => cornerRect(corner, big, viewport))

    rects.forEach((rect) => expect(rect).toMatchObject({ width: 800, height: 500 }))
    expect(rects[0]).toMatchObject({ left: PIP_EDGE_MARGIN, top: PIP_EDGE_MARGIN })
    expect(rects[3]).toMatchObject({ left: 800 - PIP_EDGE_MARGIN, top: 500 - PIP_EDGE_MARGIN })
  })

  it('snaps a dropped window to the corner of the quadrant its middle is in', () => {
    expect(nearestCorner({ left: 1200, top: 100, width: 300, height: 200 }, viewport)).toBe(PIP_CORNER.TOP_RIGHT)
    expect(nearestCorner({ left: 100, top: 700, width: 300, height: 200 }, viewport)).toBe(PIP_CORNER.BOTTOM_LEFT)
  })

  it('puts the resize handle on the corner facing the middle of the screen', () => {
    const rect = cornerRect(PIP_CORNER.BOTTOM_LEFT, placement, viewport)

    expect(innerCorner(rect, viewport)).toBe(PIP_CORNER.TOP_RIGHT)
  })

  it('keeps a snapped window in its corner as it is resized from its inner corner', () => {
    const start = cornerRect(PIP_CORNER.BOTTOM_LEFT, placement, viewport)
    const grown = resizeRect(start, PIP_CORNER.TOP_RIGHT, 100, -60, viewport)

    expect(grown.left).toBe(start.left)
    expect(grown.top + grown.height).toBe(start.top + start.height)
    expect(grown).toMatchObject({ width: 500, height: 285 })

    const stored = placementFor(grown, viewport, false)

    expect(rectFor(stored, viewport, false)).toEqual(grown)
  })

  it('stores a freeform drop where it landed, and keeps it on screen when the viewport shrinks', () => {
    const stored = placementFor({ left: 700, top: 400, width: 400, height: 225 }, viewport, true)

    expect(stored.corner).toBeNull()
    expect(rectFor(stored, { width: 900, height: 500 }, true)).toMatchObject({ left: 500, top: 275 })
  })

  it('snaps a freeform window to a corner once freeform is switched off', () => {
    const stored = placementFor({ left: 1100, top: 100, width: 400, height: 225 }, viewport, true)

    expect(rectFor(stored, viewport, false)).toEqual(cornerRect(PIP_CORNER.TOP_RIGHT, stored, viewport))
  })

  it('cascades windows that share a corner towards the middle', () => {
    const first = cornerRect(PIP_CORNER.BOTTOM_LEFT, placement, viewport, 0)
    const second = cornerRect(PIP_CORNER.BOTTOM_LEFT, placement, viewport, 1)

    expect(second.left).toBeGreaterThan(first.left)
    expect(second.top).toBeLessThan(first.top)
  })
})
