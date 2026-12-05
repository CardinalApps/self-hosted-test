import clsx from 'clsx'

import Icon from '../../typography/Icon'
import Visualizer from '../../visualizers/Visualizer/Visualizer'
import {
  useVisualizerCycle,
  VISUALIZER_FADE_IN_MS,
  VISUALIZER_FADE_OUT_MS,
} from '../../visualizers/Visualizer/useVisualizerCycle'

type ReleaseArtworkProps = {
  coverSrc?: string,
  hasThumbnails?: boolean,
  // Only the wide player cycles through the visualizers; the mini player is far too small for them
  interactive?: boolean,
  // The element the visualizers analyse, which is the Howl driving this player
  mediaElement?: HTMLMediaElement | null,
}

/**
 * The square in the player that holds the release cover. In the wide player it is also the
 * visualizer: each click advances it to the next one, and past the last one back to the cover.
 */
const ReleaseArtwork = ({ coverSrc, hasThumbnails, interactive, mediaElement }: ReleaseArtworkProps) => {
  const { layers, cycle, fail, cycling } = useVisualizerCycle({ interactive: !!interactive })

  return (
    <div
      className={clsx('release-image', !hasThumbnails && 'no-image', cycling && 'interactive')}
      onClick={cycle}
    >
      {layers.map(({ slot, leaving, visible, onReady }) => (
        <div
          key={slot ?? 'cover'}
          className={clsx('release-image-layer', visible && 'visible')}
          style={{ transitionDuration: `${leaving ? VISUALIZER_FADE_OUT_MS : VISUALIZER_FADE_IN_MS}ms` }}
        >
          {slot === null
            ? (coverSrc ? <img src={coverSrc} /> : <Icon fa="fas fa-music" />)
            : (
              <Visualizer
                variant={slot}
                mediaElement={mediaElement}
                onReady={onReady}
                onError={fail}
              />
            )
          }
        </div>
      ))}
    </div>
  )
}

export default ReleaseArtwork
