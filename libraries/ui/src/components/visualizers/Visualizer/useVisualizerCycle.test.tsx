import type { ReactNode } from 'react'
import { act, renderHook } from '@testing-library/react'
import { Provider } from 'react-redux'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { store } from '../../../store'
import { layoutActions } from '../../../store/slices/layout'
import { useVisualizerCycle, VISUALIZER_FADE_OUT_MS } from './useVisualizerCycle'

const wrapper = ({ children }: { children: ReactNode }) => <Provider store={store}>{children}</Provider>

describe('useVisualizerCycle', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    store.dispatch(layoutActions.setPlaybackVisualizer(null))
  })
  afterEach(() => vi.useRealTimers())

  it('moves from the cover to the first visualizer once it has faded out and warmed up, and keeps the choice', () => {
    const { result } = renderHook(() => useVisualizerCycle({ interactive: true }), { wrapper })
    expect(result.current.current).toBeNull()

    act(() => result.current.cycle())
    expect(result.current.layers).toHaveLength(2)
    act(() => vi.advanceTimersByTime(VISUALIZER_FADE_OUT_MS))
    expect(store.getState().layout.playbackVisualizer).toBeNull()

    act(() => result.current.layers[1].onReady())
    expect(result.current.layers).toHaveLength(1)
    expect(result.current.layers[0].slot).toBe('spectrum-bars')
    expect(store.getState().layout.playbackVisualizer).toBe('spectrum-bars')
  })

  it('falls back to the cover for good when a canvas cannot render', () => {
    store.dispatch(layoutActions.setPlaybackVisualizer('synthwave'))
    const { result } = renderHook(() => useVisualizerCycle({ interactive: true }), { wrapper })
    expect(result.current.layers[0].slot).toBe('synthwave')

    act(() => result.current.fail())
    expect(result.current.layers[0].slot).toBeNull()
    expect(result.current.cycling).toBe(false)
    expect(store.getState().layout.playbackVisualizer).toBeNull()
  })

  it('shows the cover and never cycles when not interactive', () => {
    store.dispatch(layoutActions.setPlaybackVisualizer('synthwave'))
    const { result } = renderHook(() => useVisualizerCycle({ interactive: false }), { wrapper })

    act(() => result.current.cycle())
    expect(result.current.layers).toHaveLength(1)
    expect(result.current.layers[0].slot).toBeNull()
  })
})
