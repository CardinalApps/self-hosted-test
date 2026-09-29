import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import clsx from 'clsx'

import Scrubber from '../../interaction/Scrubber'
import { useAppDispatch } from '../../../hooks/useAppDispatch'
import { useAppSelector } from '../../../hooks/useAppSelector'
import { useStrings } from '../../../hooks/useStrings'
import { ensureEngine, getEngine, useVideoBufferedEnd, useVideoPosition } from '../../../lib/videoEngine'
import { videoActions, videoSelectors } from '../../../store/slices/video'
import {
  DEFAULT_PLAYBACK_RATES,
  PRESENTATION,
  SEEK_STEP_SECONDS,
  VIDEO_STATUS,
} from '../../../store/slices/video/constants'

import VideoPlayerMenu from './VideoPlayerMenu'
import { formatTime } from './formatTime'
import i18n from './i18n'

import type { VideoSubtitleTrack } from './types'

import './VideoPlayer.css'

export type VideoPlayerProps = {
  playerId: string,
  className?: string,
  // Where the player is being shown. A theater will draw its own chrome around a 'theater' player
  variant?: 'pip' | 'theater',
}

// How long the controls stay up after the pointer stops moving over a playing film
const CONTROLS_IDLE_MS = 2500

const volumeIcon = (volume: number, muted: boolean) => {
  if (muted || volume <= 0) {
    return 'fas fa-volume-mute'
  }

  return volume < 0.5 ? 'fas fa-volume-down' : 'fas fa-volume-up'
}

/**
 * One player: its film and its controls. The `<video>` is the engine's, borrowed while this is
 * mounted and handed back when it unmounts, so a player can move between views without stopping.
 * Every control dispatches a command; nothing here tells the element what to do.
 */
const VideoPlayer = ({ playerId, className, variant = 'pip' }: VideoPlayerProps) => {
  const t = useStrings(i18n)
  const dispatch = useAppDispatch()
  const player = useAppSelector((state) => videoSelectors.player(state, playerId))
  const screenRef = useRef<HTMLDivElement>(null)
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [idle, setIdle] = useState(false)
  const [scrubbing, setScrubbing] = useState<number | null>(null)
  const [draggingVolume, setDraggingVolume] = useState<number | null>(null)

  const position = useVideoPosition(playerId)
  const bufferedEnd = useVideoBufferedEnd(playerId)

  useLayoutEffect(() => {
    const screen = screenRef.current

    if (!screen) {
      return
    }

    const engine = ensureEngine(playerId)

    engine.adopt(screen)

    return () => engine.park()
  }, [playerId])

  useEffect(() => () => {
    if (idleTimerRef.current) {
      clearTimeout(idleTimerRef.current)
    }
  }, [])

  if (!player) {
    return null
  }

  const source = player.sources[player.currentIndex]
  const isPlaying = player.status === VIDEO_STATUS.PLAYING
  const isUnplayable = player.status === VIDEO_STATUS.UNPLAYABLE
  const isFullscreen = player.presentation === PRESENTATION.FULLSCREEN
  const duration = player.durationSeconds || source?.durationSeconds || 0
  const shownPosition = scrubbing ?? position
  const shownVolume = draggingVolume ?? player.volume
  const hasList = player.sources.length > 1
  const subtitles = source?.subtitles ?? []
  const controlsHidden = idle && isPlaying && scrubbing === null

  const from = () => getEngine(playerId)?.getPosition() ?? position

  const togglePlay = () => dispatch(videoActions.togglePlay({ playerId }))
  const toggleFullscreen = () => dispatch(videoActions.setPresentation({
    playerId,
    presentation: isFullscreen ? PRESENTATION.PIP : PRESENTATION.FULLSCREEN,
  }))

  // Any movement over the player brings the controls back, and a still pointer lets them fade
  const wake = () => {
    setIdle(false)

    if (idleTimerRef.current) {
      clearTimeout(idleTimerRef.current)
    }

    idleTimerRef.current = setTimeout(() => setIdle(true), CONTROLS_IDLE_MS)
  }

  const flags = (track: VideoSubtitleTrack) => [
    track.isForced ? t('subtitles.forced') : null,
    track.isHearingImpaired ? t('subtitles.hearing-impaired') : null,
  ].filter(Boolean).join(' · ')

  /* Embedded tracks are listed but not selectable: they are the ones a viewer is most likely to go
     looking for, and a menu that hid them would look like the file has none. */
  const subtitleItems = [
    { id: '', label: t('subtitles.off'), selected: !player.selectedSubtitleId },
    ...subtitles.map((track) => {
      const canSelect = track.kind === 'external' && !!track.src

      return {
        id: track.id,
        label: track.label,
        detail: flags(track) || (canSelect ? undefined : t('subtitles.embedded.hint')),
        selected: player.selectedSubtitleId === track.id,
        disabled: !canSelect,
        hint: canSelect ? undefined : t('subtitles.embedded.hint'),
      }
    }),
  ]

  const chapterTicks = duration > 0
    ? (source?.chapters ?? []).filter((chapter) => chapter.startMs > 0).map((chapter) => ({
      key: chapter.startMs,
      left: `${Math.min(100, (chapter.startMs / 1000 / duration) * 100)}%`,
      title: chapter.title,
    }))
    : []

  return (
    <div
      className={clsx('video-player', `variant-${variant}`, className, {
        playing: isPlaying,
        'controls-hidden': controlsHidden,
      })}
      onPointerMove={wake}
      onPointerLeave={() => isPlaying && setIdle(true)}
    >
      <div className="video-player-screen" ref={screenRef} onClick={togglePlay} onDoubleClick={toggleFullscreen} />

      {player.buffering && isPlaying && (
        <div className="video-player-center" aria-hidden="true">
          <i className="fas fa-circle-notch fa-spin video-player-spinner" />
        </div>
      )}

      {player.status === VIDEO_STATUS.ENDED && (
        <div className="video-player-center">
          <button type="button" className="video-player-big-button" onClick={togglePlay}>
            <i className="fas fa-redo" />
            <span>{t('ended.replay')}</span>
          </button>
        </div>
      )}

      {isUnplayable && !!source && (
        <div className="video-player-notice">
          <i className="fas fa-film" />
          <h2>{t('unplayable.title')}</h2>
          <p>{t('unplayable.body')}</p>
          <p className="format">
            {t('unplayable.format', {
              format: source.codecString ? `${source.mimeType}; ${source.codecString}` : source.mimeType,
            })}
          </p>
        </div>
      )}

      {player.status === VIDEO_STATUS.ERROR && (
        <div className="video-player-notice">
          <h2>{t('error.title')}</h2>
          <p>{player.lastError}</p>
        </div>
      )}

      <div className="video-player-controls" onDoubleClick={(event) => event.stopPropagation()}>
        <div className="video-player-timeline">
          <Scrubber
            value={shownPosition}
            min={0}
            max={duration || 1}
            buffered={bufferedEnd}
            onChange={({ value }) => setScrubbing(value)}
            onChangeEnd={({ value }) => {
              dispatch(videoActions.seekTo({ playerId, seconds: value }))
              setScrubbing(null)
            }}
          />
          {chapterTicks.map((tick) => (
            <span key={tick.key} className="video-player-chapter-tick" style={{ left: tick.left }} title={tick.title} />
          ))}
        </div>

        <div className="video-player-bar">
          <button
            type="button"
            className="video-player-button"
            title={isPlaying ? t('controls.pause') : t('controls.play')}
            aria-label={isPlaying ? t('controls.pause') : t('controls.play')}
            disabled={isUnplayable}
            onClick={togglePlay}
          >
            <i className={isPlaying ? 'fas fa-pause' : 'fas fa-play'} />
          </button>

          {hasList && (
            <>
              <button
                type="button"
                className="video-player-button secondary"
                title={t('controls.previous')}
                aria-label={t('controls.previous')}
                onClick={() => dispatch(videoActions.previous({ playerId }))}
              >
                <i className="fas fa-step-backward" />
              </button>
              <button
                type="button"
                className="video-player-button secondary"
                title={t('controls.next')}
                aria-label={t('controls.next')}
                disabled={player.currentIndex >= player.sources.length - 1}
                onClick={() => dispatch(videoActions.next({ playerId }))}
              >
                <i className="fas fa-step-forward" />
              </button>
            </>
          )}

          <button
            type="button"
            className="video-player-button secondary skip"
            title={t('controls.seek-backward')}
            aria-label={t('controls.seek-backward')}
            onClick={() => dispatch(videoActions.seekBy({ playerId, seconds: -SEEK_STEP_SECONDS, from: from() }))}
          >
            <i className="fas fa-undo-alt" />
          </button>
          <button
            type="button"
            className="video-player-button secondary skip"
            title={t('controls.seek-forward')}
            aria-label={t('controls.seek-forward')}
            onClick={() => dispatch(videoActions.seekBy({ playerId, seconds: SEEK_STEP_SECONDS, from: from() }))}
          >
            <i className="fas fa-redo-alt" />
          </button>

          <div className="video-player-volume">
            <button
              type="button"
              className="video-player-button"
              title={player.muted ? t('controls.unmute') : t('controls.mute')}
              aria-label={player.muted ? t('controls.unmute') : t('controls.mute')}
              onClick={() => dispatch(videoActions.setMuted({ playerId, muted: !player.muted }))}
            >
              <i className={volumeIcon(shownVolume, player.muted)} />
            </button>
            <div className="video-player-volume-slider" title={t('controls.volume')}>
              {/* A drag goes straight to the element for instant feedback; the store is written on
                  release, so a drag does not thrash the persisted state. */}
              <Scrubber
                value={player.muted ? 0 : shownVolume}
                min={0}
                max={1}
                onChange={({ value }) => {
                  getEngine(playerId)?.setVolume(value)
                  setDraggingVolume(value)
                }}
                onChangeEnd={({ value }) => {
                  dispatch(videoActions.setVolume({ playerId, volume: value }))
                  setDraggingVolume(null)
                }}
              />
            </div>
          </div>

          <span className="video-player-time">
            {formatTime(shownPosition, duration)}
            {duration > 0 && <span className="duration"> / {formatTime(duration, duration)}</span>}
          </span>

          <span className="video-player-spacer" />

          {!!subtitles.length && (
            <VideoPlayerMenu
              className="subtitles"
              title={t('controls.subtitles')}
              icon="fas fa-closed-captioning"
              active={!!player.selectedSubtitleId}
              items={subtitleItems}
              onSelect={(id) => dispatch(videoActions.selectSubtitle({ playerId, subtitleId: id || null }))}
            />
          )}

          <VideoPlayerMenu
            className="rate"
            title={t('controls.playback-rate')}
            text={`${player.rate}×`}
            active={player.rate !== 1}
            items={DEFAULT_PLAYBACK_RATES.map((rate) => ({
              id: String(rate),
              label: `${rate}×`,
              selected: rate === player.rate,
            }))}
            onSelect={(id) => dispatch(videoActions.setRate({ playerId, rate: Number(id) }))}
          />

          <button
            type="button"
            className="video-player-button"
            title={isFullscreen ? t('controls.exit-fullscreen') : t('controls.fullscreen')}
            aria-label={isFullscreen ? t('controls.exit-fullscreen') : t('controls.fullscreen')}
            onClick={toggleFullscreen}
          >
            <i className={isFullscreen ? 'fas fa-compress' : 'fas fa-expand'} />
          </button>
        </div>
      </div>
    </div>
  )
}

export default VideoPlayer
