import { useCallback, useEffect, useRef } from 'react'
import clsx from 'clsx'
import type { MediaController as MediaControllerElement } from 'media-chrome'
import {
  MediaController,
  MediaControlBar,
  MediaPlayButton,
  MediaSeekBackwardButton,
  MediaSeekForwardButton,
  MediaTimeRange,
  MediaTimeDisplay,
  MediaMuteButton,
  MediaVolumeRange,
  MediaPlaybackRateButton,
  MediaPipButton,
  MediaFullscreenButton,
  MediaLoadingIndicator,
  MediaPosterImage,
} from 'media-chrome/react'

import { useAppDispatch } from '../../../hooks/useAppDispatch'
import { useAppSelector } from '../../../hooks/useAppSelector'
import { useStrings } from '../../../hooks/useStrings'
import { videoPlayerActions, videoPlayerSelectors } from '../../../store/slices/videoPlayer'
import {
  DEFAULT_PLAYBACK_RATES,
  DRIFT_TOLERANCE_SECONDS,
  PROGRESS_REPORT_INTERVAL_MS,
  SEEK_STEP_SECONDS,
  VIDEO_STATUS,
} from '../../../store/slices/videoPlayer/constants'

import { probeCanPlay } from './canPlay'
import { useChapterTrackUrl } from './chapters'
import VideoPlayerSubtitleMenu from './VideoPlayerSubtitleMenu'
import useVideoPlayerShortcuts from './useVideoPlayerShortcuts'
import i18n from './i18n'

import type { VideoProgressHandler, VideoProgressReason } from './types'

import './VideoPlayer.css'

export type VideoPlayerProps = {
  className?: string,
  /* Fired every 10 seconds while playing, and on every pause, seek, unload and ending. The player
     never talks to a server itself; whoever mounts it owns the PATCH. */
  onProgress?: VideoProgressHandler,
  /* Set when the stream lives on another origin and its subtitle tracks need CORS. Left off by
     default because it turns a server that sends no CORS headers into a dead element. */
  crossOrigin?: 'anonymous' | 'use-credentials',
  autoFocus?: boolean,
}

/* Which of Media Chrome's request events maps onto which command. Media Chrome would otherwise
   drive the element directly, and then a remote and a theater would be looking at a player whose
   real state lives in the DOM instead of the store. */
const REQUEST_EVENTS = [
  'mediaplayrequest',
  'mediapauserequest',
  'mediaseekrequest',
  'mediamuterequest',
  'mediaunmuterequest',
  'mediavolumerequest',
  'mediaplaybackraterequest',
] as const

/* Buffering is not an instruction to stop. Only these statuses pause the element, so a `waiting`
   report mid-seek cannot come back around and pause the film the viewer is still watching. */
const PAUSING_STATUSES: string[] = [VIDEO_STATUS.PAUSED, VIDEO_STATUS.IDLE, VIDEO_STATUS.ENDED]

/**
 * A renderer and a command sink. The element follows the store; the store hears back through the
 * report actions, and never through anything the element did on its own initiative.
 */
const VideoPlayer = ({ className, onProgress, crossOrigin, autoFocus }: VideoPlayerProps) => {
  const t = useStrings(i18n)
  const dispatch = useAppDispatch()

  const source = useAppSelector(videoPlayerSelectors.currentSource)
  const status = useAppSelector(videoPlayerSelectors.status)
  const positionSeconds = useAppSelector(videoPlayerSelectors.positionSeconds)
  const seekRequestId = useAppSelector(videoPlayerSelectors.seekRequestId)
  const volume = useAppSelector(videoPlayerSelectors.volume)
  const muted = useAppSelector(videoPlayerSelectors.muted)
  const playbackRate = useAppSelector(videoPlayerSelectors.playbackRate)
  const selectedSubtitleId = useAppSelector(videoPlayerSelectors.selectedSubtitleId)
  const externalSubtitles = useAppSelector(videoPlayerSelectors.externalSubtitles)
  const drift = useAppSelector(videoPlayerSelectors.drift)
  const hasNext = useAppSelector(videoPlayerSelectors.hasNext)
  const hasPrevious = useAppSelector(videoPlayerSelectors.hasPrevious)
  const lastError = useAppSelector(videoPlayerSelectors.lastError)

  const videoRef = useRef<HTMLVideoElement>(null)
  const controllerRef = useRef<MediaControllerElement>(null)
  const pendingSeekRef = useRef<number | null>(null)
  const sourceRef = useRef(source)
  const driftRef = useRef(drift)
  const onProgressRef = useRef(onProgress)

  sourceRef.current = source
  driftRef.current = drift
  onProgressRef.current = onProgress

  const chapterTrackUrl = useChapterTrackUrl(source?.chapters ?? [], source?.durationSeconds)
  const verdict = source ? probeCanPlay(source) : 'no'
  const playable = !!source && verdict !== 'no'

  useVideoPlayerShortcuts()

  // Builds one progress report from the element, which is the only thing that knows where it is
  const reportProgress = useCallback((reason: VideoProgressReason) => {
    const video = videoRef.current
    const current = sourceRef.current

    if (!video || !current || !onProgressRef.current) {
      return
    }

    onProgressRef.current({
      videoId: current.videoId,
      queueItemId: current.queueItemId,
      positionSeconds: video.currentTime || 0,
      durationSeconds: Number.isFinite(video.duration) ? video.duration : current.durationSeconds ?? 0,
      reason,
    })
  }, [])

  // Seeks now, or on the next loadedmetadata if the element has not read the file's header yet
  const applySeek = useCallback((seconds: number) => {
    const video = videoRef.current

    if (!video) {
      return
    }

    if (video.readyState >= 1) {
      video.currentTime = seconds
    } else {
      pendingSeekRef.current = seconds
    }
  }, [])

  // A file this browser cannot decode never reaches the element
  useEffect(() => {
    if (source && !playable) {
      dispatch(videoPlayerActions.reportStatus(VIDEO_STATUS.UNPLAYABLE))
    }
  }, [dispatch, source?.videoId, playable])

  // A new source is a new file: load it, then land on its resume point
  useEffect(() => {
    const video = videoRef.current

    if (!video || !playable) {
      return
    }

    video.load()
    pendingSeekRef.current = sourceRef.current?.resumeAtSeconds ?? 0
  }, [source?.src, playable])

  // The element follows the commanded status, never the other way around
  useEffect(() => {
    const video = videoRef.current

    if (!video || !playable) {
      return
    }

    if (status === VIDEO_STATUS.PLAYING) {
      if (video.paused) {
        video.play().catch((error: DOMException) => {
          /* A browser refusing to autoplay is not a broken file, and saying so would put an error
             screen in front of a viewer who only has to press play. */
          if (error?.name === 'NotAllowedError') {
            dispatch(videoPlayerActions.reportStatus(VIDEO_STATUS.PAUSED))
          } else {
            dispatch(videoPlayerActions.reportError(error?.message ?? String(error)))
          }
        })
      }
    } else if (PAUSING_STATUSES.includes(status) && !video.paused) {
      video.pause()
    }
  }, [dispatch, status, playable, source?.src])

  // Seek commands are told apart from position reports by the id, which only a command bumps
  useEffect(() => {
    if (seekRequestId > 0) {
      applySeek(positionSeconds)
      reportProgress('seek')
    }
  }, [seekRequestId])

  useEffect(() => {
    const video = videoRef.current

    if (video) {
      video.volume = volume
      video.muted = muted
      video.playbackRate = playbackRate
    }
  }, [volume, muted, playbackRate, source?.src])

  // Subtitle selection lives in the store, so the element's track modes are derived from it
  useEffect(() => {
    const video = videoRef.current

    if (!video) {
      return
    }

    video.querySelectorAll('track[kind="subtitles"]').forEach((element) => {
      const trackElement = element as HTMLTrackElement

      if (trackElement.track) {
        trackElement.track.mode = trackElement.dataset.trackId === selectedSubtitleId ? 'showing' : 'disabled'
      }
    })
  }, [selectedSubtitleId, externalSubtitles, source?.src])

  /* Media Chrome's controls ask for things; the store decides them. Stopping the request in the
     capture phase means the controller never sees it, so the element is left alone until an
     effect above moves it. Fullscreen and picture-in-picture are deliberately not in this list:
     they are what one viewer's screen is doing, not what the film is doing, and both need to stay
     inside the click that asked for them. */
  useEffect(() => {
    const controller = controllerRef.current

    if (!controller) {
      return
    }

    const onRequest = (event: Event) => {
      const detail = (event as CustomEvent).detail

      event.stopPropagation()
      event.preventDefault()

      switch (event.type) {
        case 'mediaplayrequest':
          return void dispatch(videoPlayerActions.play())
        case 'mediapauserequest':
          return void dispatch(videoPlayerActions.pause())
        case 'mediaseekrequest':
          return void dispatch(videoPlayerActions.seekTo(Number(detail)))
        case 'mediamuterequest':
          return void dispatch(videoPlayerActions.setMuted(true))
        case 'mediaunmuterequest':
          return void dispatch(videoPlayerActions.setMuted(false))
        case 'mediavolumerequest':
          return void dispatch(videoPlayerActions.setVolume(Number(detail)))
        case 'mediaplaybackraterequest':
          return void dispatch(videoPlayerActions.setPlaybackRate(Number(detail)))
        default:
          return undefined
      }
    }

    REQUEST_EVENTS.forEach((type) => controller.addEventListener(type, onRequest, true))

    return () => REQUEST_EVENTS.forEach((type) => controller.removeEventListener(type, onRequest, true))
  }, [dispatch, playable])

  useEffect(() => {
    if (status !== VIDEO_STATUS.PLAYING) {
      return
    }

    const interval = setInterval(() => reportProgress('interval'), PROGRESS_REPORT_INTERVAL_MS)

    return () => clearInterval(interval)
  }, [status, reportProgress])

  /* The last report of a session. Unmounting covers closing the player and leaving the page in an
     SPA; pagehide covers the tab going away, where React cleanup is not guaranteed to run. */
  useEffect(() => {
    const onPageHide = () => reportProgress('unload')

    window.addEventListener('pagehide', onPageHide)

    return () => {
      window.removeEventListener('pagehide', onPageHide)
      reportProgress('unload')
    }
  }, [reportProgress])

  const onTimeUpdate = () => {
    const video = videoRef.current

    if (!video) {
      return
    }

    dispatch(videoPlayerActions.reportPosition(video.currentTime))

    const target = driftRef.current

    if (!target) {
      return
    }

    /* Where the authority says this film should be right now. The player reports how far off it
       is either way, and only snaps when coasting would no longer catch up unnoticed. */
    const expected = target.targetPositionSeconds + (Date.now() - target.targetWallTimeMs) / 1000
    const driftSeconds = video.currentTime - expected

    dispatch(videoPlayerActions.reportDrift(driftSeconds))

    if (Math.abs(driftSeconds) > DRIFT_TOLERANCE_SECONDS) {
      video.currentTime = Math.max(0, expected)
    }
  }

  const onLoadedMetadata = () => {
    const video = videoRef.current

    if (!video) {
      return
    }

    dispatch(videoPlayerActions.reportDuration(Number.isFinite(video.duration) ? video.duration : 0))

    if (pendingSeekRef.current !== null) {
      video.currentTime = pendingSeekRef.current
      pendingSeekRef.current = null
    }

    video.volume = volume
    video.muted = muted
    video.playbackRate = playbackRate
  }

  const onEnded = () => {
    reportProgress('ended')
    dispatch(hasNext ? videoPlayerActions.next() : videoPlayerActions.reportStatus(VIDEO_STATUS.ENDED))
  }

  if (!source) {
    return null
  }

  if (!playable) {
    return (
      <div className={clsx('video-player', 'unplayable', className)}>
        <div className="video-player-notice">
          <i className="fas fa-film" />
          <h2>{t('unplayable.title')}</h2>
          <p>{t('unplayable.body')}</p>
          <p className="format">{t('unplayable.format', { format: source.codecString ? `${source.mimeType}; ${source.codecString}` : source.mimeType })}</p>
        </div>
      </div>
    )
  }

  return (
    <MediaController
      ref={controllerRef}
      className={clsx('video-player', className)}
      noHotkeys
      autohide="2"
    >
      <video
        ref={videoRef}
        slot="media"
        src={source.src}
        poster={source.poster}
        crossOrigin={crossOrigin}
        playsInline
        preload="metadata"
        autoFocus={autoFocus}
        onTimeUpdate={onTimeUpdate}
        onLoadedMetadata={onLoadedMetadata}
        onDurationChange={onLoadedMetadata}
        onWaiting={() => dispatch(videoPlayerActions.reportStatus(VIDEO_STATUS.LOADING))}
        onPlaying={() => dispatch(videoPlayerActions.reportStatus(VIDEO_STATUS.PLAYING))}
        onPause={() => {
          reportProgress('pause')
          dispatch(videoPlayerActions.reportStatus(VIDEO_STATUS.PAUSED))
        }}
        onEnded={onEnded}
        onError={() => dispatch(videoPlayerActions.reportError(videoRef.current?.error?.message || 'media error'))}
      >
        {!!chapterTrackUrl && <track kind="chapters" src={chapterTrackUrl} default />}
        {externalSubtitles.map((track) => (
          <track
            key={track.id}
            data-track-id={track.id}
            kind="subtitles"
            label={track.label}
            srcLang={track.language}
            src={track.src}
          />
        ))}
      </video>

      {!!source.poster && <MediaPosterImage slot="poster" src={source.poster} />}
      <MediaLoadingIndicator slot="centered-chrome" noAutohide />

      {!!lastError && (
        <div className="video-player-error" slot="centered-chrome">
          <h2>{t('error.title')}</h2>
          <p>{lastError}</p>
        </div>
      )}

      <MediaControlBar>
        <MediaPlayButton />
        {(hasPrevious || hasNext) && (
          <>
            <button
              type="button"
              className="video-player-step"
              title={t('controls.previous')}
              disabled={!hasPrevious}
              onClick={() => dispatch(videoPlayerActions.previous())}
            >
              <i className="fas fa-step-backward" />
            </button>
            <button
              type="button"
              className="video-player-step"
              title={t('controls.next')}
              disabled={!hasNext}
              onClick={() => dispatch(videoPlayerActions.next())}
            >
              <i className="fas fa-step-forward" />
            </button>
          </>
        )}
        <MediaSeekBackwardButton seekOffset={SEEK_STEP_SECONDS} />
        <MediaSeekForwardButton seekOffset={SEEK_STEP_SECONDS} />
        <MediaTimeRange />
        <MediaTimeDisplay showDuration />
        <MediaMuteButton />
        <MediaVolumeRange />
        <VideoPlayerSubtitleMenu />
        <MediaPlaybackRateButton rates={[...DEFAULT_PLAYBACK_RATES]} />
        <MediaPipButton />
        <MediaFullscreenButton />
      </MediaControlBar>
    </MediaController>
  )
}

export default VideoPlayer
