import { useSyncExternalStore } from 'react'

const QUERY = '(prefers-reduced-motion: reduce)'

const subscribe = (change: () => void) => {
  const query = typeof window !== 'undefined' ? window.matchMedia?.(QUERY) : undefined
  query?.addEventListener('change', change)

  return () => query?.removeEventListener('change', change)
}

const reduced = () => typeof window !== 'undefined' && !!window.matchMedia?.(QUERY).matches

// For motion the brand's zeroed durations can't stop: an SVG animation.
export const useReducedMotion = () => useSyncExternalStore(subscribe, reduced, () => true)
