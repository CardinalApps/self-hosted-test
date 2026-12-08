import clsx from 'clsx'

import { useCanvasLoop } from '../useCanvasLoop'
import { SunsetParams, SunsetRenderer } from './SunsetRenderer'

import './Sunset.css'

export const SUNSET_DEFAULTS: SunsetParams = {
  skyTop: '#140a33',
  skyMid: '#5a1a6e',
  skyLow: '#ff6f8e',
  horizon: '#ffb59a',
  sunTop: '#ffe08a',
  sunBottom: '#ff4f8b',
  ground: '#12062a',
  grid: '#ff3fae',
  skyGrid: '#9c6bff',
  mountain: '#2b0f52',
  ridge: '#ff7ad9',
  road: '#0c0420',
  roadLine: '#ffcf8a',
  palm: '#0b0318',
  tapeShell: '#5a4a80',
  tapeLabel: '#f4e7c9',
  tapeStripe: '#ff7a3d',
  tapeStripe2: '#ff4f8b',
  vanishX: 0.27,
  horizonY: 0.61,
  sunSize: 0.28,
  sunSet: 0.35,
  sunStripes: 6,
  gridSize: 1.21,
  skyGridAmount: 0.91,
  roadOffset: 2.16,
  roadWidth: 1.4,
  mountainHeight: 0.07,
  palmSize: 0.5,
  palmSway: 0.12,
  tapeLane: 0.1,
  tapeDistance: 4.2,
  tapeSize: 0.9,
  walkRate: 7,
  travelSpeed: 2.2,
  stars: 1.35,
  pixelSize: 1.5,
  colorLevels: 48,
  dither: 0.76,
  scanlines: 0.54,
}

type SunsetProps = {
  params?: Partial<SunsetParams>,
  className?: string,
  paused?: boolean,
  /* Redraw at most this many times a second; 0 draws on every animation frame */
  maxFps?: number,
  // Fired when the canvas cannot render at all, so the caller can show something else
  onError?: () => void,
}

/* A retro arcade sunset: a road running off toward a striped sun between neon-ridged mountains, a glowing grid on
   the ground and in the sky, palm trees swaying along the street, and a mixtape walking toward it all on the spot
   while the world rolls past, drawn in big soft pixels with stepped colour */
const Sunset = ({ params, className, paused = false, maxFps = 0, onError }: SunsetProps) => {
  const merged = { ...SUNSET_DEFAULTS, ...params }
  const canvasRef = useCanvasLoop({
    create: (canvas) => new SunsetRenderer(canvas),
    draw: (renderer, t) => renderer.render(t, merged),
    paused,
    maxFps,
    onError,
  })

  return <canvas ref={canvasRef} className={clsx('sunset', className)} />
}

export default Sunset
