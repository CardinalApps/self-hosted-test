import { Icon, MusicNotesIcon } from '@cardinalapps/branding/icon'

import useVisualizer from '../../../../components/visualizers/Visualizer/useVisualizer'
import { useVisualizerCycle } from '../../../../components/visualizers/Visualizer/useVisualizerCycle'
import type { VisualizerVariant } from '../../../../components/visualizers/Visualizer/variants'
import { useStrings } from '../../../../hooks/useStrings'
import { focusRing } from '../../../shell/Layout'
import strings from '../PlaybackSidebar/i18n'

type CanvasProps = {
  variant: VisualizerVariant,
  mediaElement?: HTMLMediaElement | null,
  onReady: () => void,
  onError: () => void,
}

const Canvas = (props: CanvasProps) => {
  const ref = useVisualizer(props)

  return <canvas ref={ref} className="block size-full" />
}

export type VisualizerProps = {
  coverSrc?: string,
  // The element playing the track, which the visualizers listen to.
  mediaElement?: HTMLMediaElement | null,
  'data-testid'?: string,
}

/**
 * The playing track's cover, which is also its visualizer: pressing it moves on to the next one,
 * and past the last back to the cover. The choice is remembered, and a browser that can't draw them
 * keeps the cover.
 */
export const Visualizer = ({ coverSrc, mediaElement, 'data-testid': testId }: VisualizerProps) => {
  const t = useStrings(strings)
  const { layers, current, cycle, fail, cycling } = useVisualizerCycle({ interactive: true })

  const square = (
    <>
      {layers.map(({ slot, leaving, visible, onReady }) => (
        <span
          key={slot ?? 'cover'}
          className={[
            'absolute inset-0 flex items-center justify-center transition-opacity ease-standard motion-reduce:transition-none',
            leaving ? 'duration-fast' : 'duration-slow',
            visible ? 'opacity-100' : 'opacity-0',
          ].join(' ')}
        >
          {slot === null
            ? (coverSrc
              ? <img src={coverSrc} alt="" className="block size-full object-cover" />
              : <Icon icon={MusicNotesIcon} className="text-(length:--cb-type-heading-font-size) text-text-soft" />)
            : <Canvas variant={slot} mediaElement={mediaElement} onReady={onReady} onError={fail} />}
        </span>
      ))}
    </>
  )
  const frame = 'relative block aspect-square w-full overflow-hidden bg-surface-hover'

  if (!cycling) {
    return <div data-testid={testId} data-visualizer="cover" className={frame}>{square}</div>
  }

  return (
    <button
      type="button"
      data-testid={testId}
      data-visualizer={current ?? 'cover'}
      aria-label={t('playback-sidebar.visualizer')}
      onClick={cycle}
      className={`${frame} cursor-pointer border-0 p-0 ${focusRing}`}
    >
      {square}
    </button>
  )
}
