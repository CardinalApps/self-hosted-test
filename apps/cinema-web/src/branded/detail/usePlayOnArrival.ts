import { useEffect, useRef } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'

/*
  A link that asks for playback (`?play=1`, from `/open`) starts it once the page has what it
  needs. The parameter goes first, so Back or a reload doesn't start it again, and so the player's
  own history entry, pushed as it opens, isn't replaced.
*/
export const usePlayOnArrival = (ready: boolean, play: () => void) => {
  const [params] = useSearchParams()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const asked = params.get('play') === '1'
  const done = useRef(false)

  useEffect(() => {
    if (!asked || !ready || done.current) {
      return
    }
    done.current = true
    const rest = new URLSearchParams(params)
    rest.delete('play')
    const search = rest.toString()
    navigate({ pathname, search: search ? `?${search}` : '' }, { replace: true })
    play()
  }, [asked, ready, play, params, pathname, navigate])
}
