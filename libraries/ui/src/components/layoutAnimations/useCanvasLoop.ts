import { useEffect, useRef } from 'react'
import type { RefObject } from 'react'

/* An element's rectangle in backing-store pixels, y measured upward from the bottom edge like gl_FragCoord */
export interface CanvasFrame {
  x0: number
  y0: number
  x1: number
  y1: number
}

export interface CanvasRenderer {
  // Backing store size, and how many backing pixels make up one CSS pixel
  resize(w: number, h: number, pxScale: number): void
  dispose(): void
}

type CanvasLoopOptions<R extends CanvasRenderer> = {
  create: (canvas: HTMLCanvasElement) => R,
  draw: (renderer: R, timeSec: number, frame: CanvasFrame | null) => void,
  /* An element the animation reacts to; measured every frame and handed to draw */
  frameRef?: RefObject<HTMLElement | null>,
  paused?: boolean,
  /* Redraw at most this many times a second; 0 draws on every animation frame */
  maxFps?: number,
  // Fired when the canvas cannot render at all, so the caller can show something else
  onError?: () => void,
}

/* The canvas never exceeds this many device pixels wide */
const MAX_BACKING_WIDTH = 2560

/* Runs a clock-driven WebGL renderer on a canvas: sizing, the frame loop, pausing off-screen, the fps
   cap, reduced motion and context loss. Returns the ref to put on the canvas */
export function useCanvasLoop<R extends CanvasRenderer>(options: CanvasLoopOptions<R>) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const optionsRef = useRef(options)
  optionsRef.current = options

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) {
      return
    }

    let renderer: R
    try {
      renderer = optionsRef.current.create(canvas)
    } catch {
      optionsRef.current.onError?.()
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
       and font loads */
    const frame: CanvasFrame = { x0: 0, y0: 0, x1: 0, y1: 0 }
    const lastFrame: CanvasFrame = { x0: -1, y0: -1, x1: -1, y1: -1 }
    const measureFrame = (): CanvasFrame | null => {
      const el = optionsRef.current.frameRef?.current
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
      if (optionsRef.current.paused) {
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
      const maxFps = optionsRef.current.maxFps ?? 0
      if (maxFps > 0 && now - lastDraw < 1000 / maxFps - 2) {
        return
      }
      lastDraw = now
      dirty = false
      const t = reducedMotion ? 30 : (now - start) / 1000
      optionsRef.current.draw(renderer, t, f)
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
      renderer = optionsRef.current.create(canvas)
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

  return canvasRef
}
