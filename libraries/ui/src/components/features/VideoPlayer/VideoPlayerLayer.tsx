import { useEffect, useRef } from 'react'
import clsx from 'clsx'

import { useAppDispatch } from '../../../hooks/useAppDispatch'
import { useAppSelector } from '../../../hooks/useAppSelector'
import { useStrings } from '../../../hooks/useStrings'
import Icon from '../../typography/Icon'
import { videoPlayerActions, videoPlayerSelectors } from '../../../store/slices/videoPlayer'
import { LAYER_MODE } from '../../../store/slices/videoPlayer/constants'

import VideoPlayer from './VideoPlayer'
import useMediaSession from './useMediaSession'
import i18n from './i18n'

import type { VideoProgressHandler } from './types'

import './VideoPlayer.css'

export type VideoPlayerLayerProps = {
  onProgress?: VideoProgressHandler,
  crossOrigin?: 'anonymous' | 'use-credentials',
}

/* The player's home in an ordinary app: a floating window over whatever page the viewer is on,
   which expands to fill the viewport and back again. There is no route behind it, on purpose -
   watching is not a place you navigate to. A theater is the case that gets its own URL, and its
   chrome (curtain, lobby, chat, the shared control bar) wraps this rather than living inside it. */
const VideoPlayerLayer = ({ onProgress, crossOrigin }: VideoPlayerLayerProps) => {
  const t = useStrings(i18n)
  const dispatch = useAppDispatch()
  const isOpen = useAppSelector(videoPlayerSelectors.isOpen)
  const layerMode = useAppSelector(videoPlayerSelectors.layerMode)
  const source = useAppSelector(videoPlayerSelectors.currentSource)
  const sources = useAppSelector(videoPlayerSelectors.sources)
  const currentIndex = useAppSelector(videoPlayerSelectors.currentIndex)
  const frameRef = useRef<HTMLDivElement>(null)

  useMediaSession()

  /* Fullscreen is the browser's, not ours, so the store asks for it and then follows whatever the
     browser actually did - including the viewer pressing Esc or F11 behind our back. */
  useEffect(() => {
    const frame = frameRef.current

    if (!frame || typeof document === 'undefined') {
      return
    }

    if (layerMode === LAYER_MODE.FULLSCREEN && document.fullscreenElement !== frame) {
      frame.requestFullscreen?.().catch(() => dispatch(videoPlayerActions.setLayerMode(LAYER_MODE.EXPANDED)))
    } else if (layerMode !== LAYER_MODE.FULLSCREEN && document.fullscreenElement === frame) {
      document.exitFullscreen?.().catch(() => undefined)
    }
  }, [dispatch, layerMode])

  useEffect(() => {
    const onFullscreenChange = () => {
      if (!document.fullscreenElement && layerMode === LAYER_MODE.FULLSCREEN) {
        dispatch(videoPlayerActions.setLayerMode(LAYER_MODE.EXPANDED))
      }
    }

    document.addEventListener('fullscreenchange', onFullscreenChange)

    return () => document.removeEventListener('fullscreenchange', onFullscreenChange)
  }, [dispatch, layerMode])

  if (!isOpen || !source) {
    return null
  }

  const expanded = layerMode === LAYER_MODE.EXPANDED || layerMode === LAYER_MODE.FULLSCREEN

  return (
    <div className={clsx('video-player-layer', layerMode)} data-mode={layerMode}>
      <div className="video-player-frame" ref={frameRef}>
        <header className="video-player-titlebar">
          <div className="titles">
            <p className="title">{source.title}</p>
            {!!source.subtitle && <p className="subtitle">{source.subtitle}</p>}
          </div>

          {sources.length > 1 && (
            <p className="counter">{t('counter', { index: currentIndex + 1, total: sources.length })}</p>
          )}

          <Icon
            fa={expanded ? 'fas fa-compress-alt' : 'fas fa-expand-alt'}
            title={expanded ? t('controls.collapse') : t('controls.expand')}
            onClick={() => dispatch(videoPlayerActions.setLayerMode(expanded ? LAYER_MODE.PIP : LAYER_MODE.EXPANDED))}
          />
          <Icon
            fa="fas fa-times"
            title={t('controls.close')}
            onClick={() => dispatch(videoPlayerActions.close())}
          />
        </header>

        <VideoPlayer onProgress={onProgress} crossOrigin={crossOrigin} />
      </div>
    </div>
  )
}

export default VideoPlayerLayer
