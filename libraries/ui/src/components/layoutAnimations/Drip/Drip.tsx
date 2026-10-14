import { useEffect, useRef } from 'react'
import type { RefObject } from 'react'
import clsx from 'clsx'

import { LOOM_DEFAULTS } from '../Loom/Loom'
import { DripParams, DripRenderer } from './DripRenderer'
import { CAPSULE_FLOATS, DripScene, MAX_CAPSULES } from './dripScene'
import { PaintLayout, measurePaintLayout } from './paintMask'

import './Drip.css'

export const DRIP_DEFAULTS: DripParams = {
  colors: LOOM_DEFAULTS.colors,
  colorStep: LOOM_DEFAULTS.colorStep,
  fieldScale: LOOM_DEFAULTS.fieldScale,
  warp: LOOM_DEFAULTS.warp,
  density: 5,
  thickness: 1,
  linger: 45,
  gloss: 0.6,
  glitch: 1,
  glitchEvery: 3.5,
  glitchMesh: 0.5,
  glitchPatch: 90,
  glitchMeshCell: 10,
}

/* The canvas never exceeds this many device pixels wide, nor this many device pixels per CSS pixel */
const MAX_BACKING_WIDTH = 2560
const MAX_PX_SCALE = 2

type DripProps = {
  /* A positioned element covering the page the paint runs down; see measurePaintLayout for the markers
     inside it that the paint reads */
  rootRef: RefObject<HTMLElement | null>,
  params?: Partial<DripParams>,
  className?: string,
}

/**
 * Paint spilling over the bottom of the hero and dripping down the page: catching on the tops of headline
 * letters, running off their edges or down their fronts, sticking to the wall, and pooling on the floor.
 *
 * The canvas lives in the page rather than fixed to the screen, so the browser's own scrolling carries it
 * and the text together and the paint can never lag behind the letters it sits on. It is taller than the
 * screen, and every frame it is moved to keep the screen inside it and redrawn for where it now sits.
 */
const Drip = ({ rootRef, params, className }: DripProps) => {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const paramsRef = useRef<DripParams>(DRIP_DEFAULTS)
  paramsRef.current = { ...DRIP_DEFAULTS, ...params }

  useEffect(() => {
    const canvas = canvasRef.current
    const root = rootRef.current
    if (!canvas || !root) return
    /* still paint would have to be drawn mid-pour; with reduced motion there is simply no dripping */
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    let renderer: DripRenderer
    try {
      renderer = new DripRenderer(canvas)
    } catch {
      return
    }
    canvas.style.visibility = 'visible'

    const scene = new DripScene()
    const capsules = new Float32Array(MAX_CAPSULES * CAPSULE_FLOATS)
    let layout: PaintLayout | null = null
    let cssH = 0

    const measure = () => {
      layout = measurePaintLayout(root)
      if (layout) scene.setWorld(layout.world)
    }
    const applySize = () => {
      const rect = canvas.getBoundingClientRect()
      cssH = rect.height
      const raw = Math.min(MAX_PX_SCALE, devicePixelRatio)
      const pxScale = raw * Math.min(1, MAX_BACKING_WIDTH / Math.max(1, rect.width * raw))
      renderer.resize(Math.max(1, Math.round(rect.width * pxScale)), Math.max(1, Math.round(cssH * pxScale)), pxScale)
    }

    /* The layout is re-read after the page settles from a resize or a font swap rather than on every
       observation, since tracing the letters takes a few milliseconds */
    let measureTimer = 0
    const scheduleMeasure = () => {
      window.clearTimeout(measureTimer)
      measureTimer = window.setTimeout(measure, 120)
    }
    const ro = new ResizeObserver(scheduleMeasure)
    ro.observe(root)
    const canvasRo = new ResizeObserver(applySize)
    canvasRo.observe(canvas)
    measure()
    document.fonts?.ready.then(measure)

    let raf = 0
    let lastTop = -1
    const start = performance.now()
    const loop = (now: DOMHighResTimeStamp) => {
      raf = requestAnimationFrame(loop)
      if (!layout) return
      const viewTop = -root.getBoundingClientRect().top
      const overscan = Math.max(0, (cssH - window.innerHeight) / 2)
      const top = Math.round(Math.min(Math.max(0, viewTop - overscan), Math.max(0, layout.height - cssH)))
      if (top !== lastTop) {
        canvas.style.transform = `translate3d(0, ${top}px, 0)`
        lastTop = top
      }
      const t = (now - start) / 1000
      const p = paramsRef.current
      const count = scene.build(t, top, top + cssH, p, capsules)
      renderer.render(t, p, capsules, count, { samples: scene.hem, count: scene.hemCount, step: scene.hemStep }, top, layout.hero)
    }
    const startLoop = () => {
      if (!raf) raf = requestAnimationFrame(loop)
    }
    const stopLoop = () => {
      cancelAnimationFrame(raf)
      raf = 0
    }
    const onVisibility = () => (document.hidden ? stopLoop() : startLoop())
    document.addEventListener('visibilitychange', onVisibility)
    /* The browser can take the GPU context away at any time, so the paint is rebuilt when it comes back */
    const onLost = (e: Event) => {
      e.preventDefault()
      stopLoop()
    }
    const onRestored = () => {
      try {
        renderer = new DripRenderer(canvas)
      } catch {
        return
      }
      applySize()
      startLoop()
    }
    canvas.addEventListener('webglcontextlost', onLost)
    canvas.addEventListener('webglcontextrestored', onRestored)
    startLoop()

    return () => {
      stopLoop()
      window.clearTimeout(measureTimer)
      ro.disconnect()
      canvasRo.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
      canvas.removeEventListener('webglcontextlost', onLost)
      canvas.removeEventListener('webglcontextrestored', onRestored)
      renderer.dispose()
    }
  }, [rootRef])

  return <canvas ref={canvasRef} className={clsx('drip', className)} aria-hidden="true" />
}

export default Drip
