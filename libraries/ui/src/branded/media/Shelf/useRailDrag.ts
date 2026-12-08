import { useEffect, useRef } from 'react'
import type { DragEvent, MouseEvent, PointerEvent, RefObject } from 'react'

import { nearestSnap, startDrag, takesDrag } from './drag'
import type { Drag } from './drag'

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

// Longer than any smooth scroll, for a browser that never says the scroll ended.
const FLING_FALLBACK_MS = 1200

// Where the rail's scroll position puts each card at the snap edge, as `scroll-snap-align: start` would.
const snapPoints = (el: HTMLElement) => {
  const style = getComputedStyle(el)
  const rtl = style.direction === 'rtl'
  const rail = el.getBoundingClientRect()
  const range = Math.max(0, el.scrollWidth - el.clientWidth)
  const [min, max] = rtl ? [-range, 0] : [0, range]

  return [...el.children].map((item) => {
    const box = item.getBoundingClientRect()
    const point = rtl
      ? el.scrollLeft + (box.right - rail.right) + (parseFloat(style.scrollPaddingRight) || 0)
      : el.scrollLeft + (box.left - rail.left) - (parseFloat(style.scrollPaddingLeft) || 0)

    return Math.min(max, Math.max(min, point))
  })
}

/*
  Click and drag for a rail, by mouse or pen: it follows the pointer with its snap off, flings on in
  the direction it was going, and settles on a card. A press that moved is a drag, and its click
  is swallowed, so dragging never opens what's under the pointer. Touch is left to the browser.
  The rail is `data-dragging` while held and `data-flinging` until it settles.
*/
export const useRailDrag = (rail: RefObject<HTMLElement | null>) => {
  const press = useRef<{ pointerId: number, drag: Drag } | null>(null)
  const swallow = useRef(false)
  const settle = useRef<() => void>(() => undefined)

  useEffect(() => () => settle.current(), [])

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    const el = rail.current
    if (!el || !takesDrag(event)) {
      return
    }
    settle.current()
    press.current = { pointerId: event.pointerId, drag: startDrag(event.clientX, el.scrollLeft, event.timeStamp, el.clientWidth) }
  }

  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    const el = rail.current
    const held = press.current
    if (!el || !held || held.pointerId !== event.pointerId) {
      return
    }
    const { dragging, scrollLeft } = held.drag.move(event.clientX, event.timeStamp)
    if (!dragging) {
      return
    }
    if (el.dataset.dragging === undefined) {
      el.dataset.dragging = ''
      el.dataset.flinging = ''
      el.setPointerCapture?.(event.pointerId)
      window.getSelection()?.removeAllRanges()
    }
    el.scrollLeft = scrollLeft
  }

  const release = (event: PointerEvent<HTMLElement>) => {
    const el = rail.current
    const held = press.current
    if (!el || !held || held.pointerId !== event.pointerId) {
      return
    }
    press.current = null
    const { dragged, target } = held.drag.release(event.timeStamp)
    if (!dragged) {
      return
    }
    delete el.dataset.dragging
    if (el.hasPointerCapture?.(event.pointerId)) {
      el.releasePointerCapture(event.pointerId)
    }
    if (event.type === 'pointerup') {
      swallow.current = true
      window.setTimeout(() => { swallow.current = false }, 0)
    }

    // The snap stays off until the fling has landed on a card, so turning it back on moves nothing.
    let timer = 0
    const done = () => {
      window.clearTimeout(timer)
      el.removeEventListener('scrollend', done)
      delete el.dataset.flinging
      settle.current = () => undefined
    }
    settle.current = done
    el.addEventListener('scrollend', done)
    timer = window.setTimeout(done, FLING_FALLBACK_MS)

    const to = nearestSnap(target, snapPoints(el))
    if (Math.abs(to - el.scrollLeft) < 1) {
      done()
      return
    }
    el.scrollTo({ left: to, behavior: reducedMotion() ? 'auto' : 'smooth' })
  }

  const onClickCapture = (event: MouseEvent<HTMLElement>) => {
    if (swallow.current) {
      swallow.current = false
      event.preventDefault()
      event.stopPropagation()
    }
  }

  // A link or image would otherwise be picked up and dragged out of the page.
  const onDragStart = (event: DragEvent<HTMLElement>) => event.preventDefault()

  return { onPointerDown, onPointerMove, onPointerUp: release, onPointerCancel: release, onClickCapture, onDragStart }
}
