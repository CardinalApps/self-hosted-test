import { useCallback, useEffect, useState } from 'react'
import { useStore } from 'react-redux'
import { PlayerSpinner } from '@cardinalapps/ui/players/PlayerChrome'
import { PlayerError } from '@cardinalapps/ui/players/PlayerError'
import useVideoDriver from '@cardinalapps/ui/src/hooks/useVideoDriver'
import { useAppDispatch } from '@cardinalapps/ui/src/hooks/useAppDispatch'
import { useAppSelector } from '@cardinalapps/ui/src/hooks/useAppSelector'
import { STORE_KEY, videoActions, videoSelectors } from '@cardinalapps/ui/src/store/slices/video'
import type { VideoSliceState } from '@cardinalapps/ui/src/store/slices/video'

import Player from './Player'
import { pending, usePending } from './pending'
import usePlayerHistory from './usePlayerHistory'

const anyPlayer = (state: unknown) => Object.keys((state as { [STORE_KEY]: VideoSliceState })[STORE_KEY].players).length > 0

/*
  The player, mounted once over the signed-in app: the video driver, which plays and saves history
  whether or not anything shows, and the full-viewport layer over the playing player, or over a play
  that is still being loaded. Only one player plays at a time here.
*/
export const PlayerHost = () => {
  useVideoDriver()

  const dispatch = useAppDispatch()
  const store = useStore()
  const playerIds = useAppSelector(videoSelectors.playerIds)
  const focused = useAppSelector(videoSelectors.focusedPlayerId)
  const waiting = usePending()
  const [root, setRoot] = useState<HTMLDivElement | null>(null)
  const open = !!focused || !!waiting

  useEffect(() => {
    playerIds.filter((id) => id !== focused).forEach((playerId) => dispatch(videoActions.close({ playerId })))
  }, [dispatch, playerIds, focused])

  const closeNow = useCallback(() => {
    pending.cancel()
    dispatch(videoActions.closeAll())
  }, [dispatch])

  const close = usePlayerHistory(open, closeNow, () => anyPlayer(store.getState()) || !!pending.get())

  /*
    The app under the player is out of reach of Tab and screen readers while it's open. Declared
    before the effect below, so the app is live again by the time focus goes back to it.
  */
  useEffect(() => {
    if (!open || !root?.parentElement) {
      return undefined
    }

    const under = [...root.parentElement.children].filter((el) => el !== root && !el.hasAttribute('inert'))
    under.forEach((el) => el.setAttribute('inert', ''))

    return () => under.forEach((el) => el.removeAttribute('inert'))
  }, [open, root])

  // The page behind keeps its place and doesn't scroll under the player.
  useEffect(() => {
    if (!open) {
      return undefined
    }

    const { documentElement } = document
    const was = documentElement.style.overflow
    const focusedBefore = document.activeElement as HTMLElement | null

    documentElement.style.overflow = 'hidden'

    return () => {
      documentElement.style.overflow = was
      focusedBefore?.focus?.()
    }
  }, [open])

  useEffect(() => {
    if (open && root && !root.contains(document.activeElement)) {
      root.focus()
    }
  }, [open, root])

  // Esc leaves while a play is still loading or has failed; the player has its own keys.
  useEffect(() => {
    if (!waiting || focused) {
      return undefined
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        close()
      }
    }

    window.addEventListener('keydown', onKeyDown)

    return () => window.removeEventListener('keydown', onKeyDown)
  }, [waiting, focused, close])

  if (!open) {
    return null
  }

  return (
    <div ref={setRoot} tabIndex={-1} data-slot="player-layer" className="fixed inset-0 z-40 overflow-hidden bg-ground-low text-text outline-none select-none transition-[opacity,scale] duration-base ease-standard starting:scale-98 starting:opacity-0">
      {waiting
        ? (
          <div role="dialog" aria-modal="true" aria-label={waiting.title || undefined} data-testid="player" data-status={waiting.phase === 'failed' ? 'error' : 'loading'} className="absolute inset-0">
            {waiting.phase === 'failed'
              ? <PlayerError title={waiting.title} body={waiting.body} onRetry={waiting.retry} onClose={close} />
              : <PlayerSpinner />}
          </div>
        )
        : focused && <Player playerId={focused} onClose={close} root={root} />}
    </div>
  )
}

export default PlayerHost
