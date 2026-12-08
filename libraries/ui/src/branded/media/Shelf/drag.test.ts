import { describe, expect, it } from 'vitest'

import { DRAG_THRESHOLD, nearestSnap, startDrag, takesDrag } from './drag'

describe('takesDrag', () => {
  it('takes the main button of a mouse or pen, and leaves touch to the browser', () => {
    expect(takesDrag({ pointerType: 'mouse', button: 0 })).toBe(true)
    expect(takesDrag({ pointerType: 'pen', button: 0 })).toBe(true)
    expect(takesDrag({ pointerType: 'touch', button: 0 })).toBe(false)
    expect(takesDrag({ pointerType: 'mouse', button: 2 })).toBe(false)
  })
})

describe('startDrag', () => {
  it('is a click until the pointer passes the threshold, and the rail stays put', () => {
    const drag = startDrag(100, 500, 0)

    expect(drag.move(100 - DRAG_THRESHOLD, 10)).toEqual({ dragging: false, scrollLeft: 500 })
    expect(drag.release(20)).toEqual({ dragged: false, target: 500 })
  })

  it('follows the pointer once it is a drag, the other way to the pointer', () => {
    const drag = startDrag(100, 500, 0)

    expect(drag.move(90, 10).dragging).toBe(true)
    expect(drag.move(40, 20)).toEqual({ dragging: true, scrollLeft: 560 })
    expect(drag.move(130, 30).scrollLeft).toBe(470)
  })

  it('stays a drag when the pointer comes back to where it started, so its click is still swallowed', () => {
    const drag = startDrag(100, 500, 0)

    drag.move(60, 10)
    drag.move(100, 400)

    expect(drag.release(800).dragged).toBe(true)
  })

  it('flings on in the direction the pointer was going at release', () => {
    const drag = startDrag(300, 0, 0)
    drag.move(280, 10)
    drag.move(240, 20)
    drag.move(200, 30)

    const { dragged, target } = drag.release(30)

    expect(dragged).toBe(true)
    expect(target).toBeGreaterThan(100 + 400)
  })

  it('does not fling a drag that stopped before it was let go', () => {
    const drag = startDrag(300, 0, 0)
    drag.move(200, 30)
    drag.move(200, 400)

    expect(drag.release(420).target).toBe(100)
  })

  it('flings no further than its limit', () => {
    const drag = startDrag(1000, 0, 0, 300)
    drag.move(0, 10)

    expect(drag.release(10).target).toBe(1000 + 300)
  })
})

describe('nearestSnap', () => {
  it('settles on the card position nearest where the fling ends', () => {
    expect(nearestSnap(430, [0, 200, 400, 600])).toBe(400)
    expect(nearestSnap(-40, [0, 200, 400])).toBe(0)
    expect(nearestSnap(-330, [0, -200, -400])).toBe(-400)
  })

  it('keeps the target when there are no cards', () => {
    expect(nearestSnap(120, [])).toBe(120)
  })
})
