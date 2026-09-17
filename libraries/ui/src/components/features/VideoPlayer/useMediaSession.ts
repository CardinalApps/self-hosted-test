import { useEffect } from 'react'

import { useAppDispatch } from '../../../hooks/useAppDispatch'
import { useAppSelector } from '../../../hooks/useAppSelector'
import { videoPlayerActions, videoPlayerSelectors } from '../../../store/slices/videoPlayer'
import { VIDEO_STATUS } from '../../../store/slices/videoPlayer/constants'

/* Publishes the current source to the OS, so the keyboard's media keys, the lock screen and the
   notification shade control the film. The handlers dispatch commands like every other control. */
const useMediaSession = () => {
  const dispatch = useAppDispatch()
  const source = useAppSelector(videoPlayerSelectors.currentSource)
  const status = useAppSelector(videoPlayerSelectors.status)
  const hasNext = useAppSelector(videoPlayerSelectors.hasNext)
  const hasPrevious = useAppSelector(videoPlayerSelectors.hasPrevious)

  useEffect(() => {
    const session = typeof navigator === 'undefined' ? undefined : navigator.mediaSession

    if (!session || !source) {
      return
    }

    session.metadata = new MediaMetadata({
      title: source.title,
      artist: source.subtitle ?? '',
      artwork: source.poster ? [{ src: source.poster }] : [],
    })

    return () => {
      session.metadata = null
    }
  }, [source?.videoId, source?.title, source?.subtitle, source?.poster])

  useEffect(() => {
    const session = typeof navigator === 'undefined' ? undefined : navigator.mediaSession

    if (!session) {
      return
    }

    session.playbackState = status === VIDEO_STATUS.PLAYING ? 'playing' : 'paused'

    const handlers: [MediaSessionAction, MediaSessionActionHandler | null][] = [
      ['play', () => dispatch(videoPlayerActions.play())],
      ['pause', () => dispatch(videoPlayerActions.pause())],
      ['seekbackward', () => dispatch(videoPlayerActions.seekBy(-10))],
      ['seekforward', () => dispatch(videoPlayerActions.seekBy(10))],
      ['seekto', (details) => dispatch(videoPlayerActions.seekTo(details.seekTime ?? 0))],
      ['nexttrack', hasNext ? () => dispatch(videoPlayerActions.next()) : null],
      ['previoustrack', hasPrevious ? () => dispatch(videoPlayerActions.previous()) : null],
    ]

    handlers.forEach(([action, handler]) => {
      try {
        session.setActionHandler(action, handler)
      } catch {
        // An action this browser has never heard of is not worth a console line
      }
    })

    return () => {
      handlers.forEach(([action]) => {
        try {
          session.setActionHandler(action, null)
        } catch {
          // As above
        }
      })
    }
  }, [dispatch, status, hasNext, hasPrevious])
}

export default useMediaSession
