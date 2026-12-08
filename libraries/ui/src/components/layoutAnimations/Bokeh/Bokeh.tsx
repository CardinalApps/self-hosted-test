import clsx from 'clsx'

import { useCanvasLoop } from '../useCanvasLoop'
import { BokehParams, BokehRenderer } from './BokehRenderer'

import './Bokeh.css'

export const BOKEH_DEFAULTS: BokehParams = {
  base: '#04060c',
  baseLight: '#0b1120',
  vignette: 0.35,
  sodium: '#ff8a2e',
  gold: '#f2a344',
  cream: '#ffe4bd',
  orange: '#ff6b2c',
  signalGreen: '#2fbf7a',
  mint: '#86e3c8',
  olive: '#6f6a3c',
  brown: '#6e4a32',
  mauve: '#7c5b70',
  glowGreen: '#1d7a4f',
  glowAmber: '#8a5822',
  vanishX: 0.5,
  vanishY: 0.42,
  focal: 1.2,
  travel: 0.7,
  lampSpacing: 11,
  windowDensity: 1.3,
  reflections: 0.6,
  glows: 1,
  focusDistance: 90,
  blur: 1.1,
  breath: 0.4,
  breathEvery: 16,
  pinSize: 1.2,
  energy: 0.9,
  rim: 0.5,
  ripple: 0.5,
  mottle: 0.5,
  halation: 0.6,
  fringe: 0.003,
  exposure: 1,
  accentColor: '#cc4c43',
  accentIntensity: 1.4,
  speed: 1,
  grain: 0.6,
  chime: 1,
  chimeReach: 35,
}

type BokehProps = {
  params?: Partial<BokehParams>,
  className?: string,
  paused?: boolean,
  /* Redraw at most this many times a second; 0 draws on every animation frame */
  maxFps?: number,
  // Fired when the canvas cannot render at all, so the caller can show something else
  onError?: () => void,
}

/* A night street seen through a lens focused far down it: the distant lights around the vanishing point are
   crisp points, the nearer lamps and windows open into large photographic bokeh, and the camera drifts slowly
   down the street so the lights stream out of the distance, grow and pass by */
const Bokeh = ({ params, className, paused = false, maxFps = 0, onError }: BokehProps) => {
  const merged = { ...BOKEH_DEFAULTS, ...params }
  const canvasRef = useCanvasLoop({
    create: (canvas) => new BokehRenderer(canvas),
    draw: (renderer, t) => renderer.render(t, merged),
    paused,
    maxFps,
    onError,
  })

  return <canvas ref={canvasRef} className={clsx('bokeh', className)} />
}

export default Bokeh
