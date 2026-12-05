import type { ReactNode } from 'react'
import { configureStore } from '@reduxjs/toolkit'
import { act, renderHook } from '@testing-library/react'
import { Provider } from 'react-redux'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import mediaServerUserSlice, { mediaServerUserActions } from '../../../../store/slices/mediaServerUser'
import audioSlice, { audioActions } from '../../../../store/slices/music'
import type { Player } from '../../../../store/slices/music'
import { usePlayerPaging } from './usePlayerPaging'
import { resetSharedVisiblePlayer, useSharedVisiblePlayer } from './useSharedVisiblePlayer'
import { useVolumeControl, volumeLevel } from './useVolumeControl'

const player = (id: string, state: string, at: number): Player => ({
  id,
  trackId: `track-${id}`,
  queue: { type: 'static', dynamicType: null, queueId: `queue-${id}` },
  state,
  repeat: 'off',
  rate: 1,
  volume: 1,
  initializedAt: at,
  currentPlaybackStartedAt: at,
} as unknown as Player)

const setup = (players: Player[]) => {
  const store = configureStore({
    reducer: { audio: audioSlice.reducer, mediaServerUser: mediaServerUserSlice.reducer },
    preloadedState: { audio: { players: Object.fromEntries(players.map((p) => [p.id, p])) } },
  })
  const wrapper = ({ children }: { children: ReactNode }) => <Provider store={store}>{children}</Provider>

  return { store, wrapper }
}

describe('volumeLevel', () => {
  it('reads off, low and high as the legacy speaker did', () => {
    expect(volumeLevel(0)).toBe('off')
    expect(volumeLevel(0.49)).toBe('low')
    expect(volumeLevel(0.5)).toBe('high')
  })
})

describe('useVolumeControl', () => {
  it('shows a drag at once and stores it only on release', () => {
    const { store, wrapper } = setup([player('a', 'playing', 1)])
    const { result } = renderHook(() => useVolumeControl('a'), { wrapper })

    act(() => result.current.change(0.3))
    expect(result.current.volume).toBe(0.3)
    expect(store.getState().audio.players.a.volume).toBe(1)

    act(() => result.current.commit(0.3))
    expect(store.getState().audio.players.a.volume).toBe(0.3)
  })
})

describe('usePlayerPaging', () => {
  it('wraps both ways through the players', () => {
    const { wrapper } = setup([player('a', 'paused', 1), player('b', 'paused', 2), player('c', 'paused', 3)])
    const onSwitch = vi.fn()
    const { result } = renderHook(() => usePlayerPaging('a', onSwitch), { wrapper })

    expect(result.current.canPage).toBe(true)
    result.current.previous()
    expect(onSwitch).toHaveBeenLastCalledWith('c')
    result.current.next()
    expect(onSwitch).toHaveBeenLastCalledWith('b')
  })

  it('cannot page one player', () => {
    const { wrapper } = setup([player('a', 'paused', 1)])
    const { result } = renderHook(() => usePlayerPaging('a', vi.fn()), { wrapper })

    expect(result.current.canPage).toBe(false)
  })
})

describe('useSharedVisiblePlayer', () => {
  beforeEach(resetSharedVisiblePlayer)

  it('shows the newest playing player, and one switch shows in every view', () => {
    const { store, wrapper } = setup([player('old', 'playing', 1), player('new', 'paused', 2)])
    const { result } = renderHook(() => [useSharedVisiblePlayer(), useSharedVisiblePlayer()] as const, { wrapper })

    expect(result.current[0][0]).toBe('old')

    act(() => result.current[0][1]('new'))
    expect(result.current[1][0]).toBe('new')

    act(() => {
      store.dispatch(audioActions.stop('new'))
    })
    expect(result.current[0][0]).toBe('old')
    expect(result.current[1][0]).toBe('old')
  })

  it('starts over for the next person to sign in', () => {
    const { store, wrapper } = setup([player('a', 'paused', 1), player('b', 'paused', 2)])
    act(() => {
      store.dispatch(mediaServerUserActions.setCurrent({ userId: 'one' }))
    })
    const { result } = renderHook(() => useSharedVisiblePlayer(), { wrapper })
    expect(result.current[0]).toBe('b')

    act(() => result.current[1]('a'))
    expect(result.current[0]).toBe('a')

    act(() => {
      store.dispatch(mediaServerUserActions.setCurrent({ userId: 'two' }))
    })
    expect(result.current[0]).toBe('b')
  })
})
