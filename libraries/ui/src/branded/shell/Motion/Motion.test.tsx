import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom'

import { Entrance, SETTLE_MS } from './Motion'

let go: ReturnType<typeof useNavigate>

const Page = ({ name, ready = true }: { name: string, ready?: boolean }) => {
  go = useNavigate()

  return <Entrance ready={ready}><p data-testid={name}>{name}</p></Entrance>
}

const entering = (name: string) => screen.getByTestId(name).closest('[data-slot="entrance"]')!.hasAttribute('data-entering')

describe('Entrance', () => {
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it('enters on the first page and on a page navigated to, settles once ready, and not on Back', () => {
    vi.useFakeTimers()
    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<Page key="home" name="home" />} />
          <Route path="/movie" element={<Page key="movie" name="movie" ready={false} />} />
        </Routes>
      </MemoryRouter>,
    )

    expect(entering('home')).toBe(true)
    act(() => { vi.advanceTimersByTime(SETTLE_MS) })
    expect(entering('home')).toBe(false)

    act(() => { void go('/movie') })
    expect(entering('movie')).toBe(true)
    act(() => { vi.advanceTimersByTime(SETTLE_MS * 2) })
    // Still loading: it enters when its content comes.
    expect(entering('movie')).toBe(true)

    act(() => { void go(-1) })
    expect(entering('home')).toBe(false)
  })
})
