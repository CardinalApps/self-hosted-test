import { useLayoutEffect, useRef } from 'react'
import type { RefObject } from 'react'

const showing = (element: Element | null | undefined): element is HTMLElement => (
  element instanceof HTMLElement && element.isConnected && element.getClientRects().length > 0
)

/**
 * When `ref`'s element leaves the page while it holds focus (or while `holds` says it does, for a
 * popup of its own drawn elsewhere), focus goes to the first of `targets()` still showing, instead
 * of dropping to the body.
 */
export const useFocusRescue = (
  ref: RefObject<HTMLElement | null>,
  targets: () => Array<Element | null | undefined>,
  holds?: (active: Element) => boolean,
) => {
  const latest = useRef({ targets, holds })
  latest.current = { targets, holds }

  useLayoutEffect(() => {
    const node = ref.current

    return () => {
      const active = document.activeElement
      if (!node || !active || !(node.contains(active) || latest.current.holds?.(active))) {
        return
      }
      const pick = latest.current.targets
      requestAnimationFrame(() => {
        if (document.activeElement && document.activeElement !== document.body) {
          return
        }
        pick().find(showing)?.focus({ preventScroll: true })
      })
    }
  }, [ref])
}

export const byTestId = (id: string) => document.querySelector(`[data-testid="${id}"]`)

// The shell's two queue toggles: the player bar's, and the header's while no wide bar shows.
export const queueToggles = () => [byTestId('player-queue'), byTestId('playback-sidebar-toggle')]
