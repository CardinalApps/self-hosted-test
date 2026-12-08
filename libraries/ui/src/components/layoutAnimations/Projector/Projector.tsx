import clsx from 'clsx'

import { useCanvasLoop } from '../useCanvasLoop'
import { ProjectorParams, ProjectorRenderer } from './ProjectorRenderer'

import './Projector.css'

/* Everything lives in warm orange, amber, cream and white, the scenes included; the burns carry the one red */
export const PROJECTOR_DEFAULTS: ProjectorParams = {
  base: '#0b0704',
  baseLight: '#2e1806',
  vignette: 0.55,
  lift: 0.25,
  lampX: 0.74,
  lampY: 0.42,
  lampSize: 120,
  lampIntensity: 1.15,
  lampColor: '#fff3df',
  glowColor: '#ffb04a',
  glowReach: 460,
  rays: 0.7,
  rayCount: 48,
  raySpin: 0.15,
  rayShimmer: 0.15,
  haze: 0.5,
  sceneColors: ['#ffc27a', '#ffe2a6', '#ffa95e', '#e8d890', '#fff0d2'],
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
  burnPreview: false,
  burnRate: 0.5,
  burnLength: 0.12,
  burnTravel: 0,
  burnEcho: 0.35,
  burnFlicker: 0.9,
  burnIntensity: 0.175,
  burnSize: 1,
  burnHoles: 1,
  burnRings: 0.8,
  burnMarks: 1,
  burnBands: 0.25,
  burnColor: '#ff8a33',
  burnCream: '#ffe3b0',
  scratches: 0.5,
  dust: 0.8,
  hairs: 0.4,
  cueMarks: 0.5,
  accentColor: '#cc4c43',
  accentEvery: 3.5,
  accentStrength: 0.85,
  moteDensity: 0.4,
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
   of it, perforated along both edges, carrying scratches, dust and flashing burns, while the lamp's glow breaks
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
