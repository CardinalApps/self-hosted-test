import { useEffect, useRef } from 'react'
import type { RefObject } from 'react'
import clsx from 'clsx'

import { LoomFrame, LoomParams, LoomRenderer } from './LoomRenderer'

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
  threadCount: 6,
  threadAmp: 0.12,
  threadFreq: 1.4,
  threadWidth: 0.4,
  glow: 0.4,
  threadOpacity: 0.85,
  electric: 0.5,
  spread: 0.3,
  gather: 0.85,
  gatherWidth: 0.35,
  gatherSpread: 0.05,
  speed: 1,
  frameGlow: 0.5,
  frameRepel: 28,
  frameCalm: 0.5,
  frameRadius: 12,
  resolutionScale: 0.5,
  grain: 0.3,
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
    threadOpacity: 0.85,
    glow: 0.6,
    frameCalm: 0.35,
  },
}

/* Rotates a palette written in the order a visitor sees it (the picker's and the CMS's format) into
   the cycle order above, where the two opening colours sit at the tail */
export function loomColorsFromAppearance(colors: string[]): string[] {
  return colors.length > 2 ? [...colors.slice(2), ...colors.slice(0, 2)] : colors
}

/* The canvas never exceeds this many device pixels wide; the wash is cheaper still because it
   renders at a fraction of this and is upscaled */
const MAX_BACKING_WIDTH = 2560

type LoomProps = {
  params?: Partial<LoomParams>,
  /* The element the threads flow around and the rim light hugs; measured every frame */
  frameRef?: RefObject<HTMLElement | null>,
  className?: string,
  paused?: boolean,
  /* Redraw at most this many times a second; 0 draws on every animation frame */
  maxFps?: number,
  // Fired when the canvas cannot render at all, so the caller can show something else
  onError?: () => void,
}

/**
 * A soft, slowly woven background: a warped colour wash under a few luminous threads, which bend
 * around a framed element and gather light along its edge. Pure clock-driven WebGL2.
 */
const Loom = ({ params, frameRef, className, paused = false, maxFps = 0, onError }: LoomProps) => {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const paramsRef = useRef<LoomParams>({ ...LOOM_DEFAULTS, ...params })
  const frameElRef = useRef(frameRef)
  const pausedRef = useRef(paused)
  const maxFpsRef = useRef(maxFps)
  const onErrorRef = useRef(onError)

  paramsRef.current = { ...LOOM_DEFAULTS, ...params }
  frameElRef.current = frameRef
  pausedRef.current = paused
  maxFpsRef.current = maxFps
  onErrorRef.current = onError

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) {
      return
    }

    let renderer: LoomRenderer
    try {
      renderer = new LoomRenderer(canvas)
    } catch {
      onErrorRef.current?.()
      return
    }

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    const size = { w: 0, h: 0, pxScale: 1 }
    const applySize = (cssW: number, cssH: number) => {
      const raw = devicePixelRatio
      const fit = Math.min(1, MAX_BACKING_WIDTH / Math.max(1, cssW * raw))
      size.pxScale = raw * fit
      size.w = Math.max(1, Math.round(cssW * size.pxScale))
      size.h = Math.max(1, Math.round(cssH * size.pxScale))
      renderer.resize(size.w, size.h, size.pxScale)
      dirty = true
    }

    const ro = new ResizeObserver((entries) => {
      const rect = entries[0].contentRect
      applySize(rect.width, rect.height)
    })
    ro.observe(canvas)

    /* The frame is read from layout each frame so it stays glued to the element through resizes
       and font loads; the rect is converted into backing pixels with y running upward */
    const frame: LoomFrame = { x0: 0, y0: 0, x1: 0, y1: 0 }
    const lastFrame: LoomFrame = { x0: -1, y0: -1, x1: -1, y1: -1 }
    const measureFrame = (): LoomFrame | null => {
      const el = frameElRef.current?.current
      if (!el) {
        return null
      }
      const c = canvas.getBoundingClientRect()
      const r = el.getBoundingClientRect()
      const s = size.pxScale
      frame.x0 = (r.left - c.left) * s
      frame.x1 = (r.right - c.left) * s
      frame.y0 = (c.bottom - r.bottom) * s
      frame.y1 = (c.bottom - r.top) * s
      return frame
    }

    let raf = 0
    let visible = true
    let dirty = true
    let lastDraw = -Infinity
    let start = performance.now()
    let pausedSince = 0

    const loop = (now: DOMHighResTimeStamp) => {
      raf = requestAnimationFrame(loop)
      // The clock holds while paused, so resuming carries on from the same moment
      if (pausedRef.current) {
        pausedSince = pausedSince || now
        return
      }
      if (pausedSince) {
        start += now - pausedSince
        pausedSince = 0
      }
      const f = measureFrame()
      if (f) {
        const moved = f.x0 !== lastFrame.x0 || f.y0 !== lastFrame.y0 || f.x1 !== lastFrame.x1 || f.y1 !== lastFrame.y1
        if (moved) {
          Object.assign(lastFrame, f)
          dirty = true
        }
      }
      /* With reduced motion the picture holds still: the clock is frozen and it only redraws when
         the layout under it changes */
      if (reducedMotion && !dirty) {
        return
      }
      /* The cap is measured from the last draw rather than on a fixed grid, so skipped frames never
         pile up into a burst; the small slack keeps 60Hz timestamps from just missing a 30fps slot */
      if (maxFpsRef.current > 0 && now - lastDraw < 1000 / maxFpsRef.current - 2) {
        return
      }
      lastDraw = now
      dirty = false
      const t = reducedMotion ? 30 : (now - start) / 1000
      renderer.render(t, paramsRef.current, f)
    }

    const startLoop = () => {
      if (!raf) {
        raf = requestAnimationFrame(loop)
      }
    }
    const stopLoop = () => {
      cancelAnimationFrame(raf)
      raf = 0
    }

    const io = new IntersectionObserver((entries) => {
      visible = entries[0].isIntersecting
      if (visible) {
        startLoop()
      } else {
        stopLoop()
      }
    })
    io.observe(canvas)
    startLoop()

    const onLost = (e: Event) => {
      e.preventDefault()
      stopLoop()
    }
    const onRestored = () => {
      renderer.dispose()
      renderer = new LoomRenderer(canvas)
      renderer.resize(size.w, size.h, size.pxScale)
      dirty = true
      if (visible) {
        startLoop()
      }
    }
    canvas.addEventListener('webglcontextlost', onLost)
    canvas.addEventListener('webglcontextrestored', onRestored)

    return () => {
      stopLoop()
      ro.disconnect()
      io.disconnect()
      canvas.removeEventListener('webglcontextlost', onLost)
      canvas.removeEventListener('webglcontextrestored', onRestored)
      renderer.dispose()
    }
  }, [])

  return <canvas ref={canvasRef} className={clsx('loom', className)} />
}

export default Loom
