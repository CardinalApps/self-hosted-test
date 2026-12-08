import { useEffect, useState, type RefObject } from 'react'

const reducedMotion = '(prefers-reduced-motion: reduce)'

const milliseconds = (time: string): number => {
  const match = /^(\d*\.?\d+)(ms|s)$/.exec(time.trim())

  return match ? Number(match[1]) * (match[2] === 's' ? 1000 : 1) : 0
}

/**
 * A copy of branding's `#lib/loop`, which is not vendored: keyframes run by the Web Animations API at
 * a period of their own, since the brand defines no keyframes and a component brings no stylesheet.
 * Reduced motion makes the theme's durations 0ms, and then nothing runs.
 */
export const useLoop = (element: RefObject<Element | null>, keyframes: Keyframe[], period: number, enabled = true) => {
  const [reduced, setReduced] = useState(() => typeof matchMedia === 'function' && matchMedia(reducedMotion).matches)

  useEffect(() => {
    if (typeof matchMedia !== 'function') return undefined
    const query = matchMedia(reducedMotion)
    const changed = () => setReduced(query.matches)
    query.addEventListener('change', changed)

    return () => query.removeEventListener('change', changed)
  }, [])

  useEffect(() => {
    const target = element.current
    if (!enabled || !target || typeof target.animate !== 'function') return undefined
    if (milliseconds(getComputedStyle(target).getPropertyValue('--cb-motion-duration-fast')) === 0) return undefined
    const run = target.animate(keyframes, { duration: period, iterations: Infinity })

    return () => run.cancel()
    // The keyframes are the caller's constant.
  }, [reduced, period, enabled])
}
