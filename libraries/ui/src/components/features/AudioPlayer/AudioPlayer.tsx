import { useEffect, useState } from 'react'
import type { PropsWithChildren } from 'react'
import clsx from 'clsx'
import { useAppSelector } from '../../../hooks/useAppSelector'

import Icon from '../../typography/Icon'
import MarqueeText from '../../typography/MarqueeText'
import Loading from '../../layout/Loading'
import Scrubber from '../../interaction/Scrubber'
import PlaybackControlBar from '../PlaybackSidebar/PlaybackControlBar'
import ReleaseArtwork from './ReleaseArtwork'

import { audioSelectors } from '../../../store/slices/music'
import { PLAYBACK_STATE } from '../../../store/slices/music/constants'

import { getHowl } from '../../../hooks/useHowler'
import { useReleaseCover } from '../../../hooks/useReleaseCover'
import { useCoverColors } from '../../../hooks/useCoverColors'
import { getContrastTextColor } from '../../../lib/color/getContrastTextColor'
import { settingsSelectors } from '../../../store/slices/settings'

import { useGetMusicTrackQuery, useGetMusicTrackWaveformQuery } from '../../../store/apis/musicTracks'

import { secondsToMMSS } from '../../../lib/formatting/time'
import { usePlaybackProgress } from './hooks/usePlaybackProgress'
import { usePlayerAudioParams } from './hooks/usePlayerAudioParams'
import { usePlayerTransport } from './hooks/usePlayerTransport'

import './AudioPlayer.css'

/*
  The wide layout's title aims for 24px and sheds size as the title grows, reaching the 16px
  floor around 36 characters. Character count stands in for real text measurement: the budget
  is the title row's ~318px width divided by the ~0.55em average glyph width of the 800 weight.
*/
const WIDE_TITLE_MAX_PX = 24
const WIDE_TITLE_MIN_PX = 16
const WIDE_TITLE_WIDTH_BUDGET = 578

// Font size in px for the wide layout's track title
const wideTitleFontSize = (title: string) => Math.round(
  Math.min(WIDE_TITLE_MAX_PX, Math.max(WIDE_TITLE_MIN_PX, WIDE_TITLE_WIDTH_BUDGET / title.length)),
)

type AudioPlayerProps = {
  className?: string,
  playerId: string,
  size: 'mini' | 'wide',
  onColorsLoaded?: (color: string[]) => void
  // Lets the wide player's control bar switch which player is being shown. The visible
  // player is owned by whoever renders this, so switching has to be handed back up.
  onSwitchPlayer?: (playerId: string) => void
}

/**
 * One AudioPlayer controls the playback of one audio stream.
 */
const AudioPlayer = ({
  className,
  playerId,
  size,
  onColorsLoaded,
  onSwitchPlayer,
}: PropsWithChildren<AudioPlayerProps>) => {
  const howl = getHowl(playerId)
  const { enable_glass } = useAppSelector(settingsSelectors.current)
  const players = useAppSelector(audioSelectors.players)
  const player = players?.[playerId]
  const isPlaying = player.state === PLAYBACK_STATE.PLAYING
  const isPaused = player.state === PLAYBACK_STATE.PAUSED
  const musicBlobLoading = player.state === PLAYBACK_STATE.LOADING
  const {
    data: musicTrackResponse,
    isLoading: musicTrackLoading,
  } = useGetMusicTrackQuery({ id: player.trackId })
  const track = musicTrackResponse
  const [coverSrc] = useReleaseCover(track?.release?.id, size === 'wide' ? 'medium_nocrop' : 'small_nocrop')
  const coverColors = useCoverColors(coverSrc)
  const [fadeIn, setFadeIn] = useState(false)
  const transport = usePlayerTransport(playerId)
  const { seconds: playbackSeconds, buffered: bufferedSeconds, duration } = usePlaybackProgress(playerId, player.trackId, (track?.duration as number) ?? 0)
  usePlayerAudioParams(playerId)

  // A 202 resolves to null and the data arrives later through the
  // music.waveform_ready SSE upsert; the scrubber crossfades when it lands
  const { data: waveform } = useGetMusicTrackWaveformQuery(
    { id: player.trackId },
    { skip: !player.trackId || size !== 'wide' },
  )

  // The glass background is derived from the cover art, so its icons and text need to
  // follow suit rather than the theme's static colors, or they can end up unreadable.
  const contrastStyle = enable_glass && coverColors.length > 0 && getContrastTextColor(coverColors) === 'light'
    ? { color: '#fff' }
    : undefined

  const handlePlayClick = () => transport.play()
  const handlePauseClick = () => transport.pause()
  const handlePrevClick = () => transport.previous()
  const handleNextClick = () => transport.next()
  const handleStopClick = () => transport.stop()

  useEffect(() => {
    const timeout = setTimeout(() => {
      setFadeIn(true)
    }, 100)
    return () => clearTimeout(timeout)
  }, [])

  useEffect(() => {
    if (onColorsLoaded && coverColors) {
      onColorsLoaded(coverColors)
    }
  }, [onColorsLoaded, coverColors])

  return (
    <div className={clsx("audio-player", className, !!fadeIn && 'fade-in')} data-size={size} data-state={player.state} key={playerId}>
      <div className="metadata no-collapse">
        {size === 'wide'
          ? (
            <MarqueeText
              className="audio-player-track-title"
              title={track?.title}
              style={track?.title
                ? { ...contrastStyle, fontSize: wideTitleFontSize(track.title) }
                : contrastStyle}
            >
              {track?.title}
            </MarqueeText>
          )
          : (
            <p
              className="audio-player-track-title"
              title={track?.title}
              style={contrastStyle}
            >
              {track?.title}
            </p>
          )}
        {/* <p
          className="audio-player-track-release"
          title={i18n['audio-player.release.title'][lang].replace('{release}', track?.release?.title)}
        >
          {track?.release?.title}
        </p> */}
        <p
          className="audio-player-track-artists"
          title={track?.artists?.map((artist) => artist.name)?.join(', ')}
          style={contrastStyle}
        >
          {track?.artists?.map((artist) => {
            return (
              <span key={artist.name}>{artist.name}</span>
            )
          })}
        </p>
      </div>
      <div className="controls">
        <ReleaseArtwork
          coverSrc={coverSrc}
          hasThumbnails={!!track?.release?.thumbnails}
          interactive={size === 'wide'}
          mediaElement={howl?._sounds?.[0]?._node}
        />
        <div className="audio-player-buttons">
          <Icon
            fa="fas fa-backward"
            className={clsx('audio-player-playback-button', 'prev', 'no-collapse')}
            hoverType={enable_glass ? 'glass' : 'background'}
            style={contrastStyle}
            onClick={() => handlePrevClick()}
          />
          {!!(musicTrackLoading || musicBlobLoading) && <Loading size="s" />}
          {!!isPaused && !musicTrackLoading && !musicBlobLoading &&
            <Icon
              fa="fas fa-play"
              className={clsx('audio-player-playback-button', 'play')}
              hoverType={enable_glass ? 'glass' : 'background'}
              style={contrastStyle}
              onClick={() => handlePlayClick()}
            />
          }
          {!!isPlaying && !musicTrackLoading && !musicBlobLoading &&
            <Icon
              fa="fas fa-pause"
              className={clsx('audio-player-playback-button', 'pause')}
              hoverType={enable_glass ? 'glass' : 'background'}
              style={contrastStyle}
              onClick={() => handlePauseClick()}
            />
          }
          <Icon
            fa="fas fa-forward"
            className={clsx('audio-player-playback-button', 'next', 'no-collapse')}
            hoverType={enable_glass ? 'glass' : 'background'}
            style={contrastStyle}
            onClick={() => handleNextClick()}
          />
          {size !== 'wide' &&
            <Icon
              fa="fas fa-stop"
              className={clsx('audio-player-playback-button', 'stop', 'no-collapse')}
              hoverType={enable_glass ? 'glass' : 'background'}
              style={contrastStyle}
              onClick={() => handleStopClick()}
            />
          }
        </div>
      </div>
      <div className="scrubber-row">
        <Scrubber
          className="no-collapse"
          value={playbackSeconds}
          buffered={bufferedSeconds}
          min={0}
          max={duration}
          waveform={size === 'wide' ? waveform ?? null : null}
          tintColors={coverColors}
          onChangeEnd={({ value }) => {
            transport.seek(value)
          }}
        />
        <div className="scrubber-time" style={contrastStyle}>
          <time className="current-time">{secondsToMMSS(playbackSeconds)}</time> <span className="no-collapse">/</span>
          <time className="total-time no-collapse">{duration ? secondsToMMSS(duration) : '--:--'}</time>
        </div>
      </div>
      {size === 'wide' &&
        <PlaybackControlBar playerId={playerId} onSwitchPlayer={onSwitchPlayer} />
      }
    </div>
  )
}

export default AudioPlayer
