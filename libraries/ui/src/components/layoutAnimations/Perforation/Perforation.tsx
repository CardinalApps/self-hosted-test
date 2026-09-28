import { useEffect, useRef } from 'react'
import clsx from 'clsx'

import { PerforationParams, PerforationRenderer } from './PerforationRenderer'

import './Perforation.css'

export const PERFORATION_DEFAULTS: PerforationParams = {
  base: '#101114',
  baseLight: '#1e2024',
  highlight: '#32353a',
  highlightAmount: 0.35,
  bgScale: 1.4,
  bgDrift: 1,
  vignette: 0.35,
  cellSize: 120,
  dotSpacing: 12,
  dotRadius: 1.2,
  dotColor: '#8b929c',
  dotOpacity: 0.06,
  dotBloom: 0.5,
  lightColor: '#e4edff',
  lightColor2: '#8fbaff',
  accentColor: '#cc4c43',
  accentGap: 1.5,
  intensity: 1.1,
  trainSpeed: 220,
  trainLength: 280,
  trainLead: 6,
  density: 0.43,
  horizontalShare: 0.5,
  glow: 0.5,
  glowWidth: 8,
  speed: 1,
  grain: 0.5,
}

/* The canvas never exceeds this many device pixels wide */
const MAX_BACKING_WIDTH = 2560

type PerforationProps = {
  params?: Partial<PerforationParams>,
  className?: string,
  paused?: boolean,
  /* Redraw at most this many times a second; 0 draws on every animation frame */
  maxFps?: number,
  // Fired when the canvas cannot render at all, so the caller can show something else
  onError?: () => void,
}

/* A dark charcoal field ruled with dotted grid lines that stay all but invisible until trains of
   light run along them, lighting the dots one after another like light through perforated paper */
const Perforation = ({ params, className, paused = false, maxFps = 0, onError }: PerforationProps) => {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const paramsRef = useRef<PerforationParams>({ ...PERFORATION_DEFAULTS, ...params })
  const pausedRef = useRef(paused)
  const maxFpsRef = useRef(maxFps)
  const onErrorRef = useRef(onError)

  paramsRef.current = { ...PERFORATION_DEFAULTS, ...params }
  pausedRef.current = paused
  maxFpsRef.current = maxFps
  onErrorRef.current = onError

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) {
      return
    }

    let renderer: PerforationRenderer
    try {
      renderer = new PerforationRenderer(canvas)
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
      // With reduced motion the picture holds still and only redraws when its size changes
      if (reducedMotion && !dirty) {
        return
      }
      if (maxFpsRef.current > 0 && now - lastDraw < 1000 / maxFpsRef.current - 2) {
        return
      }
      lastDraw = now
      dirty = false
      const t = reducedMotion ? 30 : (now - start) / 1000
      renderer.render(t, paramsRef.current)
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
      renderer = new PerforationRenderer(canvas)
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

  return <canvas ref={canvasRef} className={clsx('perforation', className)} />
}

export default Perforation
