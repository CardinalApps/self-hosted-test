import { useCallback, useEffect, useRef } from 'react'

const MARK = 'cinemaPlayer'

const marked = () => Boolean((window.history.state as Record<string, unknown> | null)?.[MARK])

/*
  The player as one step of browser history, so Back closes it as the remote's Back does. Opening
  pushes an entry over the page's, at the same address; closing goes back over it. `close` is how
  everything else closes the player too, so the entry never outlives it. `stillOpen` is asked when
  the hook lets go, since a player that is only being rebuilt keeps its entry.
*/
export default function usePlayerHistory(open: boolean, closeNow: () => void, stillOpen: () => boolean) {
  const latest = useRef({ closeNow, stillOpen })

  useEffect(() => {
    latest.current = { closeNow, stillOpen }
  })

  useEffect(() => {
    if (!open) {
      return undefined
    }

    if (!marked()) {
      window.history.pushState({ ...(window.history.state ?? {}), [MARK]: true }, '')
    }

    const onPop = () => {
      if (!marked()) {
        latest.current.closeNow()
      }
    }

    window.addEventListener('popstate', onPop)

    return () => {
      window.removeEventListener('popstate', onPop)

      if (!latest.current.stillOpen() && marked()) {
        window.history.back()
      }
    }
  }, [open])

  return useCallback(() => {
    if (marked()) {
      window.history.back()
    } else {
      latest.current.closeNow()
    }
  }, [])
}
