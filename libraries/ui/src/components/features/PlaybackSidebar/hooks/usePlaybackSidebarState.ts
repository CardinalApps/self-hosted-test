import { useEffect, useRef } from 'react'

import { useAppDispatch } from '../../../../hooks/useAppDispatch'
import { useAppSelector } from '../../../../hooks/useAppSelector'
import { layoutActions, layoutSelectors } from '../../../../store/slices/layout'
import { modalSelectors } from '../../../../store/slices/modal'
import { settingsSelectors } from '../../../../store/slices/settings'

export type PlaybackSidebarMode = 'closed' | 'docked' | 'floating'

/**
 * Where the playback sidebar is: closed, docked (a column of its own beside the page) or floating
 * (inset over the page, the `floating_playback_sidebar` setting). The open state lives in the
 * layout slice, so it survives navigation and, through the cached store, a reload. The mini player
 * stands down while the sidebar is open, since the sidebar carries the full one.
 */
export const usePlaybackSidebarState = () => {
  const dispatch = useAppDispatch()
  const open = useAppSelector(layoutSelectors.playbackSidebarOpen)
  const { floating_playback_sidebar } = useAppSelector(settingsSelectors.current)

  const mode: PlaybackSidebarMode = !open ? 'closed' : floating_playback_sidebar ? 'floating' : 'docked'

  return {
    open,
    mode,
    showMiniPlayer: !open,
    close: () => dispatch(layoutActions.setPlaybackSidebarOpen(false)),
    toggle: () => dispatch(layoutActions.togglePlaybackSidebar()),
  }
}

/**
 * Esc closes the open sidebar. A modal takes the key first, and so does anything `ignore` names
 * (a menu of the sidebar's own), so those close on the first press and the sidebar on the next.
 */
export const usePlaybackSidebarEscape = (open: boolean, ignore?: (event: KeyboardEvent) => boolean) => {
  const dispatch = useAppDispatch()
  const modalIsOpen = useAppSelector(modalSelectors.isOpen)
  const ignoreRef = useRef(ignore)
  ignoreRef.current = ignore

  useEffect(() => {
    if (!open) {
      return
    }
    const onEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !modalIsOpen && !ignoreRef.current?.(event)) {
        dispatch(layoutActions.setPlaybackSidebarOpen(false))
      }
    }
    document.addEventListener('keydown', onEsc)
    return () => document.removeEventListener('keydown', onEsc)
  }, [open, modalIsOpen, dispatch])
}

/**
 * Whether the sidebar was already open at first render (hydrated from the cached store), so a
 * reload lands it in place instead of sliding it in. Cleared after the first commit, so a toggle
 * still animates.
 */
export const useOpenOnLoad = (open: boolean) => {
  const openOnLoad = useRef(open)
  useEffect(() => {
    openOnLoad.current = false
  }, [])
  return openOnLoad
}
