import { useEffect, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'

/*
  A link that asks for playback (`?play=1`, from `/open`) starts it once the page has what it
  needs, then drops the parameter, so Back or a reload doesn't start it again. `play` answers
  whether there was anything to play.
*/
export const usePlayOnArrival = (ready: boolean, play: () => boolean) => {
  const [params, setParams] = useSearchParams()
  const asked = params.get('play') === '1'
  const done = useRef(false)

  useEffect(() => {
    if (!asked || !ready || done.current) {
      return
    }
    done.current = true
    play()
    setParams((current) => {
      const next = new URLSearchParams(current)
      next.delete('play')
      return next
    }, { replace: true })
  }, [asked, ready, play, setParams])
}
