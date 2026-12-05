import { useEffect, useRef, useState, useSyncExternalStore } from 'react'

import { useAppDispatch } from '../../../hooks/useAppDispatch'
import { useAppSelector } from '../../../hooks/useAppSelector'
import { layoutActions, layoutSelectors } from '../../../store/slices/layout'

import { asVisualizerVariant, nextVisualizerVariant } from './variants'
import type { VisualizerVariant } from './variants'

/* The outgoing layer clears the square before the incoming one starts arriving, so the two
   never cross-dissolve into a muddle. The incoming layer has already been rendering behind the
   fade-out by the time it is revealed. */
export const VISUALIZER_FADE_OUT_MS = 200
export const VISUALIZER_FADE_IN_MS = 400

// null is the cover art; anything else is the visualizer showing that variant
export type VisualizerSlot = VisualizerVariant | null

export type VisualizerLayer = {
  slot: VisualizerSlot,
  // On its way in: rendering, but not yet revealed
  arriving: boolean,
  // On its way out: fading
  leaving: boolean,
  visible: boolean,
  onReady: () => void,
}

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'

const subscribeReducedMotion = (change: () => void) => {
  const query = typeof window !== 'undefined' ? window.matchMedia?.(REDUCED_MOTION) : undefined
  query?.addEventListener('change', change)
  return () => query?.removeEventListener('change', change)
}

const prefersReducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.(REDUCED_MOTION).matches

/**
 * The square that holds a release's cover and, when `interactive`, cycles through the visualizers:
 * each `cycle()` advances to the next one, and past the last one back to the cover. The choice is
 * kept in the store; a canvas that cannot render takes the feature down to the cover for the session.
 * While the system asks for reduced motion the square holds the cover and does not cycle, and the
 * stored choice waits for the preference to lift. The legacy `ReleaseArtwork` and the branded sidebar's artwork both run on it.
 */
export const useVisualizerCycle = ({ interactive: wanted }: { interactive: boolean }) => {
  const dispatch = useAppDispatch()
  const reduced = useSyncExternalStore(subscribeReducedMotion, prefersReducedMotion, () => false)
  const interactive = wanted && !reduced
  const stored = asVisualizerVariant(useAppSelector(layoutSelectors.playbackVisualizer))

  const [shown, setShown] = useState<VisualizerSlot>(interactive ? stored : null)
  const [shownReady, setShownReady] = useState(shown === null)

  // undefined means nothing is on its way in; null means the cover is
  const [incoming, setIncoming] = useState<VisualizerSlot | undefined>(undefined)
  const [incomingReady, setIncomingReady] = useState(false)
  const [fadedOut, setFadedOut] = useState(false)
  const [supported, setSupported] = useState(true)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  // The preference changing while the square is up: back to the cover, or back to the stored choice.
  const [wasInteractive, setWasInteractive] = useState(interactive)
  if (wasInteractive !== interactive) {
    setWasInteractive(interactive)
    setShown(interactive ? stored : null)
    setShownReady(!interactive || stored === null)
    setIncoming(undefined)
  }

  useEffect(() => () => clearTimeout(timer.current ?? undefined), [])

  // The incoming layer only takes over once it has both cleared the old one and warmed up
  useEffect(() => {
    if (incoming === undefined || !fadedOut || !incomingReady) {
      return
    }
    setShown(incoming)
    setShownReady(true)
    setIncoming(undefined)
    setIncomingReady(false)
    setFadedOut(false)
    dispatch(layoutActions.setPlaybackVisualizer(incoming))
  }, [incoming, fadedOut, incomingReady, dispatch])

  const cycle = () => {
    if (!interactive || !supported || incoming !== undefined) {
      return
    }
    const next = nextVisualizerVariant(shown)
    // The cover has nothing to initialize, so it is only ever waiting on the fade-out
    setIncomingReady(next === null)
    setFadedOut(false)
    setIncoming(next)
    timer.current = setTimeout(() => setFadedOut(true), VISUALIZER_FADE_OUT_MS)
  }

  // A canvas that cannot render at all takes the whole feature down to the cover art
  const fail = () => {
    clearTimeout(timer.current ?? undefined)
    setSupported(false)
    setIncoming(undefined)
    setShown(null)
    setShownReady(true)
    dispatch(layoutActions.setPlaybackVisualizer(null))
  }

  const layers: VisualizerLayer[] = [{
    slot: shown,
    arriving: false,
    leaving: incoming !== undefined,
    visible: incoming === undefined && shownReady,
    onReady: () => setShownReady(true),
  }]
  if (incoming !== undefined) {
    layers.push({ slot: incoming, arriving: true, leaving: false, visible: false, onReady: () => setIncomingReady(true) })
  }

  return {
    layers,
    // The slot on screen, or the one on its way in
    current: incoming === undefined ? shown : incoming,
    cycle,
    fail,
    cycling: interactive && supported,
  }
}
