import { useEffect } from 'react'
import { useStore } from 'react-redux'

import { useAppDispatch } from '../../../hooks/useAppDispatch'
import { useAppSelector } from '../../../hooks/useAppSelector'
import { getEngine } from '../../../lib/videoEngine'
import { videoActions, videoSelectors } from '../../../store/slices/video'
import {
  ARROW_SEEK_STEP_SECONDS,
  PRESENTATION,
  SEEK_STEP_SECONDS,
  STORE_KEY,
} from '../../../store/slices/video/constants'

import type { VideoSliceState } from '../../../store/slices/video'

// Keys that belong to whatever has focus rather than to the player
const isInteractive = (target: EventTarget | null) => {
  const element = target as HTMLElement | null

  if (!element?.tagName) {
    return false
  }

  return ['INPUT', 'TEXTAREA', 'SELECT', 'A'].includes(element.tagName)
    || element.isContentEditable
    || !!element.closest('[role="menu"]')
}

/* The player keys every video site uses, acting on the focused player. Every key dispatches a
   command, exactly like every button, so a keypress and a remote arrive at the player the same way.
   The rebindable app-wide shortcuts (play/pause, next, mute and the rest) are handled with the
   music ones, in the shortcut middleware. */
const useVideoShortcuts = () => {
  const dispatch = useAppDispatch()
  const store = useStore()
  const playerId = useAppSelector(videoSelectors.focusedPlayerId)

  useEffect(() => {
    if (!playerId) {
      return
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || isInteractive(event.target)) {
        return
      }

      const player = (store.getState() as { [STORE_KEY]: VideoSliceState })[STORE_KEY].players[playerId]

      if (!player) {
        return
      }

      const from = getEngine(playerId)?.getPosition() ?? player.positionSeconds
      const seekBy = (seconds: number) => videoActions.seekBy({ playerId, seconds, from })
      const firstSubtitle = player.sources[player.currentIndex]?.subtitles
        .find((track) => track.kind === 'external' && !!track.src)

      const commands: Record<string, () => unknown> = {
        ' ': () => dispatch(videoActions.togglePlay({ playerId })),
        k: () => dispatch(videoActions.togglePlay({ playerId })),
        j: () => dispatch(seekBy(-SEEK_STEP_SECONDS)),
        l: () => dispatch(seekBy(SEEK_STEP_SECONDS)),
        ArrowLeft: () => dispatch(seekBy(-ARROW_SEEK_STEP_SECONDS)),
        ArrowRight: () => dispatch(seekBy(ARROW_SEEK_STEP_SECONDS)),
        m: () => dispatch(videoActions.setMuted({ playerId, muted: !player.muted })),
        f: () => dispatch(videoActions.setPresentation({
          playerId,
          presentation: player.presentation === PRESENTATION.FULLSCREEN ? PRESENTATION.PIP : PRESENTATION.FULLSCREEN,
        })),
        c: () => dispatch(videoActions.selectSubtitle({
          playerId,
          subtitleId: player.selectedSubtitleId ? null : firstSubtitle?.id ?? null,
        })),
      }

      const command = commands[event.key]

      if (command) {
        event.preventDefault()
        event.stopPropagation()
        command()
      }
    }

    window.addEventListener('keydown', onKeyDown)

    return () => window.removeEventListener('keydown', onKeyDown)
  }, [dispatch, store, playerId])
}

export default useVideoShortcuts
