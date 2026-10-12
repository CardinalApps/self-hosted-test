import clsx from 'clsx'

import { useCanvasLoop } from '../useCanvasLoop'
import { MurmurationParams, MurmurationRenderer } from './MurmurationRenderer'

import './Murmuration.css'

export const MURMURATION_DEFAULTS: MurmurationParams = {
  skyTop: '#070a1a',
  skyBottom: '#191834',
  waterColor: '#6c7fb8',
  nightVisibility: 0.35,
  rippleStrength: 1,
  rippleRate: 0.05,
  hookRippleRate: 3,
  rippleSpeed: 0.12,
  rippleSize: 0.03,
  satin: 1,
  reflection: 0.6,
  illumination: 1,
  illuminationFalloff: 0.5,
  vignette: 0.35,
  count: 64000,
  leaderSize: 2.2,
  leaderGlow: 1,
  leaderSpeed: 1,
  leaderRange: 0.8,
  daring: 1,
  dipRate: 1,
  dipDepth: 1,
  lagMean: 1,
  lagSpread: 0.85,
  smoothing: 1,
  wind: 1,
  coupling: 0.95,
  breakaway: 0.85,
  burstSize: 0.7,
  pointSize: 0.6,
  brightness: 1,
  flockSize: 0.85,
  centerX: 0.78,
  centerY: 0.47,
  thickness: 0.06,
  fold: 1,
  drift: 1,
  verseLength: 15,
  buildLength: 6,
  hookLength: 5,
  settleLength: 5,
  variation: 1,
  tightness: 0.35,
  surgeSize: 1,
  agitation: 1,
  agitationSpeed: 1.8,
  verseColor: '#a9c1ff',
  buildColor: '#ffc88f',
  hookColor: '#ffa347',
  accentColor: '#cc4c43',
  speed: 1,
  grain: 0.5,
}

type MurmurationProps = {
  params?: Partial<MurmurationParams>,
  className?: string,
  paused?: boolean,
  /* Redraw at most this many times a second; 0 draws on every animation frame */
  maxFps?: number,
  /* Seconds added to the clock, to show a later moment of the song */
  timeOffset?: number,
  // Fired when the canvas cannot render at all, so the caller can show something else
  onError?: () => void,
}

/* A starling murmuration of light dancing over night water behind one red lead bird, following a song. The leader
   dances, skimming and bouncing off the water, and the flock trails through its moves like a ribbon behind a dancer:
   loose through the verse, drawn in through the build, bursting away on its own as the hook lands and gathering back
   behind it as the song settles. Where the leader touches down, rings spread across the water, and as the flock warms
   it lights the water around it */
const Murmuration = ({ params, className, paused = false, maxFps = 0, timeOffset = 0, onError }: MurmurationProps) => {
  const merged = { ...MURMURATION_DEFAULTS, ...params }
  const canvasRef = useCanvasLoop({
    create: (canvas) => new MurmurationRenderer(canvas),
    draw: (renderer, t) => renderer.render(t + timeOffset, merged),
    paused,
    maxFps,
    onError,
  })

  return <canvas ref={canvasRef} className={clsx('murmuration', className)} />
}

export default Murmuration
