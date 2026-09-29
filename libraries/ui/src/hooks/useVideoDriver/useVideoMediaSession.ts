import { useEffect } from 'react'

import { useAppDispatch } from '../useAppDispatch'
import { useAppSelector } from '../useAppSelector'
import { getEngine } from '../../lib/videoEngine'
import { videoActions, videoSelectors } from '../../store/slices/video'
import { SEEK_STEP_SECONDS, VIDEO_STATUS } from '../../store/slices/video/constants'

/* Publishes the focused player to the OS, so media keys, the lock screen and the notification shade
   control it. There is one media session per page, so with several players open it follows focus.
   The handlers dispatch commands like every other control. */
const useVideoMediaSession = () => {
  const dispatch = useAppDispatch()
  const playerId = useAppSelector(videoSelectors.focusedPlayerId)
  const player = useAppSelector((state) => (playerId ? videoSelectors.player(state, playerId) : undefined))
  const source = player?.sources[player.currentIndex]
  const status = player?.status
  const hasNext = !!player && player.currentIndex < player.sources.length - 1
  const hasPrevious = !!player && player.currentIndex > 0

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

    if (!session || !playerId) {
      return
    }

    session.playbackState = status === VIDEO_STATUS.PLAYING ? 'playing' : 'paused'

    const from = () => getEngine(playerId)?.getPosition() ?? 0

    const handlers: [MediaSessionAction, MediaSessionActionHandler | null][] = [
      ['play', () => dispatch(videoActions.play({ playerId }))],
      ['pause', () => dispatch(videoActions.pause({ playerId }))],
      ['seekbackward', () => dispatch(videoActions.seekBy({ playerId, seconds: -SEEK_STEP_SECONDS, from: from() }))],
      ['seekforward', () => dispatch(videoActions.seekBy({ playerId, seconds: SEEK_STEP_SECONDS, from: from() }))],
      ['seekto', (details) => dispatch(videoActions.seekTo({ playerId, seconds: details.seekTime ?? 0 }))],
      ['nexttrack', hasNext ? () => dispatch(videoActions.next({ playerId })) : null],
      ['previoustrack', hasPrevious ? () => dispatch(videoActions.previous({ playerId })) : null],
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
  }, [dispatch, playerId, status, hasNext, hasPrevious])
}

export default useVideoMediaSession
