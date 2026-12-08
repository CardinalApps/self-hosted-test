import { useEffect, useRef } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'

import { useLinkFailure } from '../pages/Open'
import type { LinkFailure } from '../pages/Open'

/*
  What a page can do with a link's `?play=1`: nothing yet (still loading, or loading again), play,
  or say why it can't.
*/
export type Arrival = null | { play: () => void } | { failure: LinkFailure, retry?: () => void }

// A load that failed, as a link's failure: the server has nothing with the ID, or something else went wrong.
export const failureOf = (error: unknown, missing: LinkFailure, retry: () => void): Arrival => {
  const status = (error as { status?: unknown } | null | undefined)?.status

  return status === 404 || status === 400 ? { failure: missing } : { failure: 'failed', retry }
}

/*
  A link that asks for playback (`?play=1`, from `/open`) plays once the page knows whether it can,
  or says why it can't in a toast over the page. The parameter goes first, so Back or a reload
  doesn't play again, and so the player's own history entry, pushed as it opens, isn't replaced.
  Retry from the toast asks again.
*/
export const usePlayOnArrival = (arrival: Arrival) => {
  const [params] = useSearchParams()
  const { pathname, key } = useLocation()
  const navigate = useNavigate()
  const fail = useLinkFailure()
  const asked = params.get('play') === '1'
  const wanted = useRef(false)
  const seen = useRef<string | null>(null)

  useEffect(() => {
    // Once per arrival: the page renders again before the address loses the parameter.
    if (asked && seen.current !== key) {
      seen.current = key
      wanted.current = true
    }
    if (!wanted.current || !arrival) {
      return
    }
    wanted.current = false
    if (asked) {
      const rest = new URLSearchParams(params)
      rest.delete('play')
      const search = rest.toString()
      navigate({ pathname, search: search ? `?${search}` : '' }, { replace: true })
    }
    if ('play' in arrival) {
      arrival.play()
      return
    }
    const { retry } = arrival
    fail(arrival.failure, retry && (() => {
      wanted.current = true
      retry()
    }))
  }, [arrival, asked, key, params, pathname, navigate, fail])
}
