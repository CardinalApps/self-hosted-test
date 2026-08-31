import { useCallback, useEffect, useRef, useState } from 'react'

import { stepToward } from './navigation'

const usePrefersReducedMotion = () => {
  const [reduced, setReduced] = useState(false)

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReduced(query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])

  return reduced
}

/**
 * The row the marker is drawn on, and the switch that says how its next move
 * should be made.
 *
 * Arrowing moves the marker one row per `tickMs`, so a jump of four rows is
 * four renders and the marker is seen to cross the rows between. A click has
 * already told the user where the marker is going, so walking it there would
 * only make the list feel slow. Both callers state which they want before they
 * report a selection, rather than the hook guessing from the distance
 * travelled - a selection that arrives from neither (a consumer changing the
 * step's data on its own) is placed at once.
 *
 * Appearing and disappearing (a target of `-1`, or arriving from one) are
 * never travelled either, nor is anything under a reduced-motion preference.
 *
 * Mount one of these per selection list. A list that mounts already has its
 * marker in place, which is what makes a step change look like the wizard
 * opening a new step rather than the old marker sliding into it.
 */
const useTickingMarker = (target: number, tickMs: number): [number, (instant: boolean) => void] => {
  const [index, setIndex] = useState(target)
  const instantRef = useRef(true)
  const prevTargetRef = useRef(target)
  const reducedMotion = usePrefersReducedMotion()

  const setInstant = useCallback((instant: boolean) => { instantRef.current = instant }, [])

  /* The bold row and the marker must change in the same paint. The row is derived straight from
     the props, so waiting for an effect would paint the marker one frame behind it - the first
     movement is applied during render instead (React re-renders before painting), and only the
     steps after it ride the timer. */
  if (target !== prevTargetRef.current) {
    prevTargetRef.current = target

    if (index !== target) {
      const snap = instantRef.current || reducedMotion || tickMs <= 0 || index < 0 || target < 0
      setIndex(snap ? target : stepToward(index, target))
    }
  }

  useEffect(() => {
    if (index === target) return

    if (instantRef.current || reducedMotion || tickMs <= 0 || index < 0 || target < 0) {
      setIndex(target)
      return
    }

    const timer = setTimeout(() => setIndex((current) => stepToward(current, target)), tickMs)
    return () => clearTimeout(timer)
  }, [index, target, reducedMotion, tickMs])

  return [index, setInstant]
}

export default useTickingMarker
