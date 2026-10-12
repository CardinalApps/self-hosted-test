import clsx from 'clsx'

import { useCanvasLoop } from '../useCanvasLoop'
import { RippleParams, RippleRenderer } from './RippleRenderer'

import './Ripple.css'

export const RIPPLE_DEFAULTS: RippleParams = {
  base: '#000000',
  keyColor: '#eef3ff',
  rimColor: '#ffe2c4',
  bpm: 76,
  beatChance: 0.4,
  rain: 0.15,
  warmup: 10,
  centerX: 0.7,
  centerY: 0.45,
  spread: 0.35,
  dropSize: 0.02,
  dropForce: 1,
  waveSpeed: 0.45,
  calm: 0.3,
  dispersion: 0.35,
  detail: 360,
  relief: 1,
  reflection: 1,
  keyAngle: 120,
  keyTilt: 0.35,
  keySize: 0.35,
  rimAngle: -30,
  rimTilt: 0.45,
  sheen: 0.15,
  vignette: 0.3,
  speed: 1,
  grain: 0.5,
}

type RippleProps = {
  params?: Partial<RippleParams>,
  className?: string,
  paused?: boolean,
  /* Redraw at most this many times a second; 0 draws on every animation frame */
  maxFps?: number,
  // Fired when the canvas cannot render at all, so the caller can show something else
  onError?: () => void,
}

/* A pitch black pane of liquid glass with drops landing on its far side: the waves they set off spread, cross and
   settle, and the glass is seen only where they tilt it into the reflections of two soft studio lights */
const Ripple = ({ params, className, paused = false, maxFps = 0, onError }: RippleProps) => {
  const merged = { ...RIPPLE_DEFAULTS, ...params }
  const canvasRef = useCanvasLoop({
    create: (canvas) => new RippleRenderer(canvas),
    draw: (renderer, t) => renderer.render(t, merged),
    paused,
    maxFps,
    onError,
  })

  return <canvas ref={canvasRef} className={clsx('ripple', className)} />
}

export default Ripple
