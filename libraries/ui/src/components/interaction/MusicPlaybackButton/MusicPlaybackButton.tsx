import type { PropsWithChildren } from 'react'
import { useSelector } from 'react-redux'
import clsx from 'clsx'

import Icon from '../../typography/Icon'
import MusicAnimation from '../../layout/MusicAnimation'
import Loading from '../../layout/Loading'

import { settingsSelectors } from '../../../store/slices/settings'
import { useTrackPlayback } from '../MusicTrack/useTrackPlayback'

import i18n from './i18n'

import './MusicPlaybackButton.css'

export type PlayButtonSizeType = 'm' | 's'
export type MusicPlaybackButtonScope = 'track' | 'release'

type MusicPlaybackButtonProps = {
  musicTrackIds: string[],
  musicTrackTitle?: string,
  musicTrackIdToPlay: string,
  // 'track' (default): this button represents only musicTrackIdToPlay, so its
  // playing/paused/loading indicator and pause action are scoped to that one
  // track — musicTrackIds only feeds what gets queued on click. 'release': this
  // button represents the whole musicTrackIds set (e.g. an album cover), so the
  // indicator and pause action match any track in the set, same as historically.
  scope?: MusicPlaybackButtonScope,
  solid?: boolean,
  size?: PlayButtonSizeType,
  // Replaces the default play action (queueing musicTrackIds into a new player).
  // Pause behaviour is unaffected.
  onPlayClick?: () => void,
}

/**
 * Allows the user to start playing a track and to pause it.
 *
 * @param [musicTrackIds] - One or more music track IDs to queue when clicked.
 * In 'release' scope, these also count as tracks for this button: when any of
 * them are playing, this button will show the pause button, and pausing will
 * pause all of them that are playing.
 * @param [musicTrackIdToPlay] - The track ID that will be played by default
 * when clicked.
 */
const MusicPlaybackButton = ({
  musicTrackTitle,
  musicTrackIds,
  musicTrackIdToPlay,
  scope = 'track',
  solid,
  size = 's',
  onPlayClick,
}: PropsWithChildren<MusicPlaybackButtonProps>) => {
  const { lang } = useSelector(settingsSelectors.current)
  const { isPlaying, isLoading, isPaused, play: handlePlayClick, toggle: handleToggleClick } = useTrackPlayback({
    ids: musicTrackIds,
    idToPlay: musicTrackIdToPlay,
    scope,
    onPlayClick,
  })

  return (
    <div
      className={clsx('music-playback-button', !!solid && 'solid', !!size && `size-${size}`)}
    >
      {(isLoading) &&
        <Loading size="s" />
      }
      {(isPlaying || isPaused) && !isLoading &&
        <MusicAnimation onClick={handleToggleClick} isAnimating={isPlaying} />
      }
      {(!isPlaying && !isPaused) && !isLoading &&
        <Icon
          fa="fas fa-play"
          className="music-playback-button play"
          title={musicTrackTitle ? i18n['music-playback-button.title.play'][lang] : undefined}
          hoverType="icon"
          onClick={handlePlayClick}
        />
      }
    </div>
  )
}

export default MusicPlaybackButton
