import clsx from 'clsx'

import useVisualizer from './useVisualizer'
import type { VisualizerOptions } from './useVisualizer'

import './Visualizer.css'

type VisualizerProps = VisualizerOptions & {
  className?: string,
}

/**
 * An audio visualizer: a WebGL2 canvas that fills its container and animates to whatever the
 * given media element is playing.
 */
const Visualizer = ({ className, ...options }: VisualizerProps) => {
  const canvasRef = useVisualizer(options)

  return <canvas ref={canvasRef} className={clsx('visualizer', className)} />
}

export default Visualizer
