import { useEffect, useRef } from 'react'
import type { RefObject } from 'react'
import clsx from 'clsx'

import { useCanvasLoop } from '../useCanvasLoop'
import { LoomParams, LoomRenderer } from './LoomRenderer'
import type { WakePointer } from './LoomWake'

import './Loom.css'

/* Colours cycle in list order, and the wash's strongest patches sit on the last two entries at the
   start, so the tail of the list is what a visitor sees first: teal and indigo open, then crimson,
   cream, green and orange follow */
export const LOOM_DEFAULTS: LoomParams = {
  colors: ['#d43046', '#f3e2b8', '#2fad4d', '#f0812f', '#1fa39a', '#4b4fd6'],
  colorStep: 8,
  base: '#f7f5f2',
  fieldScale: 1.6,
  fieldStrength: 0.9,
  warp: 0.6,
  speed: 1,
  frameGlow: 0.5,
  frameCalm: 0.5,
  frameRadius: 12,
  resolutionScale: 0.5,
  grain: 0.3,
  glitch: 0,
  glitchEvery: 4,
  glitchMesh: 0.5,
  glitchMeshCell: 16,
  glitchPatch: 140,
  glitchOpacity: 0.5,
  wake: 0,
  wakeSize: 30,
  wakeFade: 1.6,
  wakeRipple: 24,
  wakeMesh: 0.6,
  wakeCell: 56,
}

export const LOOM_PRESETS: Record<'light' | 'dark', Partial<LoomParams>> = {
  light: {
    colors: ['#d43046', '#f3e2b8', '#2fad4d', '#f0812f', '#1fa39a', '#4b4fd6'],
    base: '#f7f5f2',
  },
  dark: {
    colors: ['#1f8a6a', '#2f55a4', '#12a3b8', '#7a4bb8', '#c85a4e'],
    base: '#121519',
    fieldStrength: 0.6,
    frameCalm: 0.35,
  },
}

/* Rotates a palette written in the order a visitor sees it (the picker's and the website's format) into
   the cycle order above, where the two opening colours sit at the tail */
export function loomColorsFromAppearance(colors: string[]): string[] {
  return colors.length > 2 ? [...colors.slice(2), ...colors.slice(0, 2)] : colors
}

type LoomProps = {
  params?: Partial<LoomParams>,
  /* The element the rim light hugs and the wash calms behind; measured every frame */
  frameRef?: RefObject<HTMLElement | null>,
  className?: string,
  paused?: boolean,
  /* Redraw at most this many times a second; 0 draws on every animation frame */
  maxFps?: number,
  // Fired when the canvas cannot render at all, so the caller can show something else
  onError?: () => void,
}

/* A drag never starts on something the visitor means to click or type into */
const INTERACTIVE = 'a, button, input, textarea, select, label, [role="button"], [contenteditable]'

/* Tracks a click-and-drag anywhere over the canvas, even through the content laid on top of it, in CSS
   pixels from the canvas's corner. Text selection is held off while dragging so the drag reads as
   moving through the paint rather than highlighting the words above it. */
function useDragPointer(canvasRef: RefObject<HTMLCanvasElement | null>, enabled: boolean) {
  const pointerRef = useRef<WakePointer>({ x: 0, y: 0, down: false })

  useEffect(() => {
    if (!enabled) return
    const pointer = pointerRef.current
    let restoreSelect: string | null = null

    const locate = (e: PointerEvent) => {
      const rect = canvasRef.current?.getBoundingClientRect()
      if (!rect) return false
      pointer.x = e.clientX - rect.left
      pointer.y = e.clientY - rect.top
      return pointer.x >= 0 && pointer.y >= 0 && pointer.x <= rect.width && pointer.y <= rect.height
    }
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 || (e.target as Element | null)?.closest?.(INTERACTIVE)) return
      if (!locate(e)) return
      pointer.down = true
      restoreSelect = document.body.style.userSelect
      document.body.style.userSelect = 'none'
      window.getSelection()?.removeAllRanges()
    }
    const onMove = (e: PointerEvent) => {
      if (pointer.down) locate(e)
    }
    const onUp = () => {
      pointer.down = false
      if (restoreSelect !== null) {
        document.body.style.userSelect = restoreSelect
        restoreSelect = null
      }
    }

    window.addEventListener('pointerdown', onDown)
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    return () => {
      onUp()
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }
  }, [canvasRef, enabled])

  return pointerRef
}

/**
 * A soft, slowly swirling background: a warped colour wash that calms behind a framed element and
 * gathers light along its edge. Optionally the paint glitches now and then, and a click-and-drag
 * ploughs a rippling wake through it that shows the glitch underneath. WebGL2.
 */
const Loom = ({ params, frameRef, className, paused = false, maxFps = 0, onError }: LoomProps) => {
  const merged = { ...LOOM_DEFAULTS, ...params }
  /* with reduced motion the clock stands still, and it must never stand still on a broken frame */
  if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    merged.glitch = 0
    merged.wake = 0
  }
  const pointerRef = useRef<WakePointer | null>(null)
  const canvasRef = useCanvasLoop({
    create: (canvas) => new LoomRenderer(canvas),
    draw: (renderer, t, frame) => renderer.render(t, merged, frame, pointerRef.current),
    frameRef,
    paused,
    maxFps,
    onError,
  })
  pointerRef.current = useDragPointer(canvasRef, merged.wake > 0).current

  return <canvas ref={canvasRef} className={clsx('loom', className)} />
}

export default Loom
