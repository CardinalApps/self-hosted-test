import type { RefObject } from 'react'
import clsx from 'clsx'

import { useCanvasLoop } from '../useCanvasLoop'
import { LoomParams, LoomRenderer } from './LoomRenderer'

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
  const merged = { ...LOOM_DEFAULTS, ...params }
  const canvasRef = useCanvasLoop({
    create: (canvas) => new LoomRenderer(canvas),
    draw: (renderer, t, frame) => renderer.render(t, merged, frame),
    frameRef,
    paused,
    maxFps,
    onError,
  })

  return <canvas ref={canvasRef} className={clsx('loom', className)} />
}

export default Loom
