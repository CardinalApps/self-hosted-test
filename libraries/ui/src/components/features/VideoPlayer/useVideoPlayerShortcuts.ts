import { useEffect } from 'react'

import { useAppDispatch } from '../../../hooks/useAppDispatch'
import { useAppSelector } from '../../../hooks/useAppSelector'
import { videoPlayerActions, videoPlayerSelectors } from '../../../store/slices/videoPlayer'
import { ARROW_SEEK_STEP_SECONDS, LAYER_MODE, SEEK_STEP_SECONDS } from '../../../store/slices/videoPlayer/constants'

// Typing in a field is not a shortcut, however much the key looks like one
const isTyping = (target: EventTarget | null) => {
  const element = target as HTMLElement | null

  if (!element?.tagName) {
    return false
  }

  return ['INPUT', 'TEXTAREA', 'SELECT'].includes(element.tagName) || element.isContentEditable
}

/* Every shortcut dispatches a command, exactly like every button. Nothing here touches the
   element, so a keypress and a theater's instruction arrive at the player the same way. */
const useVideoPlayerShortcuts = () => {
  const dispatch = useAppDispatch()
  const isOpen = useAppSelector(videoPlayerSelectors.isOpen)
  const muted = useAppSelector(videoPlayerSelectors.muted)
  const layerMode = useAppSelector(videoPlayerSelectors.layerMode)
  const selectedSubtitleId = useAppSelector(videoPlayerSelectors.selectedSubtitleId)
  const externalSubtitles = useAppSelector(videoPlayerSelectors.externalSubtitles)

  useEffect(() => {
    if (!isOpen) {
      return
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || isTyping(event.target)) {
        return
      }

      const handled = () => {
        event.preventDefault()
        event.stopPropagation()
      }

      switch (event.key) {
        case ' ':
        case 'k':
          handled()

          return void dispatch(videoPlayerActions.togglePlay())
        case 'j':
          handled()

          return void dispatch(videoPlayerActions.seekBy(-SEEK_STEP_SECONDS))
        case 'l':
          handled()

          return void dispatch(videoPlayerActions.seekBy(SEEK_STEP_SECONDS))
        case 'ArrowLeft':
          handled()

          return void dispatch(videoPlayerActions.seekBy(-ARROW_SEEK_STEP_SECONDS))
        case 'ArrowRight':
          handled()

          return void dispatch(videoPlayerActions.seekBy(ARROW_SEEK_STEP_SECONDS))
        case 'm':
          handled()

          return void dispatch(videoPlayerActions.setMuted(!muted))
        case 'f':
          handled()

          return void dispatch(videoPlayerActions.setLayerMode(
            layerMode === LAYER_MODE.FULLSCREEN ? LAYER_MODE.EXPANDED : LAYER_MODE.FULLSCREEN,
          ))
        case 'c':
          handled()

          return void dispatch(videoPlayerActions.selectSubtitle(
            selectedSubtitleId ? null : externalSubtitles[0]?.id ?? null,
          ))
        case 'Escape':
          // Esc walks the player back down a step rather than closing it, which is never an accident
          if (layerMode === LAYER_MODE.EXPANDED || layerMode === LAYER_MODE.FULLSCREEN) {
            handled()

            return void dispatch(videoPlayerActions.setLayerMode(LAYER_MODE.PIP))
          }

          return undefined
        default:
          return undefined
      }
    }

    window.addEventListener('keydown', onKeyDown)

    return () => window.removeEventListener('keydown', onKeyDown)
  }, [dispatch, isOpen, muted, layerMode, selectedSubtitleId, externalSubtitles])
}

export default useVideoPlayerShortcuts
