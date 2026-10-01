import clsx from 'clsx'

import { useCanvasLoop } from '../useCanvasLoop'
import { ProjectorParams, ProjectorRenderer } from './ProjectorRenderer'

import './Projector.css'

/* Scenes run in list order, opening on blue, which stands out best against the warm lamp; red stays out of
   the list because the red leak carries it */
export const PROJECTOR_DEFAULTS: ProjectorParams = {
  base: '#0a0507',
  baseLight: '#2a0c16',
  vignette: 0.55,
  lift: 0.25,
  lampX: 0.74,
  lampY: 0.42,
  lampSize: 120,
  lampIntensity: 1,
  lampColor: '#ffd7a3',
  glowReach: 460,
  rays: 0.7,
  rayCount: 48,
  raySpin: 0.15,
  rayShimmer: 0.15,
  haze: 0.5,
  sceneColors: ['#6a92ff', '#ffbf73', '#6ad6a2', '#b48cff', '#4fc9c0'],
  sceneLength: 9,
  sceneTint: 0.45,
  flicker: 0.03,
  filmSpeed: 45,
  cadence: 4,
  stutter: 0.35,
  weave: 0.6,
  slipEvery: 17,
  slipSize: 14,
  holePitch: 54,
  perfsPerFrame: 6,
  holeWidth: 14,
  holeHeight: 20,
  edgeWidth: 40,
  edgeDensity: 0.35,
  edgeColor: '#ffae5c',
  edgeRate: 15,
  edgeJump: 1,
  edgeJitter: 0.5,
  edgeBlur: 0.6,
  edgeGhosts: 0.5,
  edgeFlicker: 0.12,
  edgeWeave: 1.5,
  frameLine: 4,
  frameLineDarkness: 0.45,
  wear: 0.5,
  leaks: 0.3,
  leakColor: '#ff7a2e',
  leakEvery: 2.6,
  leakLength: 1.6,
  scratches: 0.5,
  dust: 0.6,
  hairs: 0.4,
  cueMarks: 0.5,
  accentColor: '#cc4c43',
  accentLength: 2.4,
  accentGap: 1.6,
  accentStrength: 0.6,
  moteDensity: 0.3,
  moteSize: 0.8,
  moteBrightness: 2.5,
  twinkle: 0.6,
  speed: 1,
  resolutionScale: 0.5,
  grain: 0.45,
}

type ProjectorProps = {
  params?: Partial<ProjectorParams>,
  className?: string,
  paused?: boolean,
  /* Redraw at most this many times a second; 0 draws on every animation frame */
  maxFps?: number,
  // Fired when the canvas cannot render at all, so the caller can show something else
  onError?: () => void,
}

/* Old footage seen by staring into the projector lamp: a strip of worn film runs up through the gate in front
   of it, perforated along both edges, carrying scratches, dust and orange leaks, while the lamp's glow breaks
   into slits of light */
const Projector = ({ params, className, paused = false, maxFps = 0, onError }: ProjectorProps) => {
  const merged = { ...PROJECTOR_DEFAULTS, ...params }
  const canvasRef = useCanvasLoop({
    create: (canvas) => new ProjectorRenderer(canvas),
    draw: (renderer, t) => renderer.render(t, merged),
    paused,
    maxFps,
    onError,
  })

  return <canvas ref={canvasRef} className={clsx('projector', className)} />
}

export default Projector
