import clsx from 'clsx'

import { useCanvasLoop } from '../useCanvasLoop'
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
  const merged = { ...PERFORATION_DEFAULTS, ...params }
  const canvasRef = useCanvasLoop({
    create: (canvas) => new PerforationRenderer(canvas),
    draw: (renderer, t) => renderer.render(t, merged),
    paused,
    maxFps,
    onError,
  })

  return <canvas ref={canvasRef} className={clsx('perforation', className)} />
}

export default Perforation
