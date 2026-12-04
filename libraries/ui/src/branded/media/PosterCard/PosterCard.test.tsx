import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { store } from '../../../store'
import { PosterCard } from './PosterCard'
import { paletteIndexFor, titleSizeClass } from './titleCard'

afterEach(cleanup)

const drawn = (node: React.ReactNode) => render(<Provider store={store}><MemoryRouter>{node}</MemoryRouter></Provider>)

describe('title cards', () => {
  it('picks the same face for the same title, by the TV hash', () => {
    expect(paletteIndexFor('Sintel')).toBe(paletteIndexFor('Sintel'))
    // h = h × 31 + c over "ab" is 97 × 31 + 98 = 3105, and 3105 mod 6 is 3
    expect(paletteIndexFor('ab')).toBe(3)
  })

  it('sets a short title at the largest size and a long word smaller, never under the floor', () => {
    expect(titleSizeClass('Up', 'portrait')).toBe('text-[13.3cqi]')
    expect(titleSizeClass('Featherstonehaugh', 'portrait')).not.toBe('text-[13.3cqi]')
    expect(titleSizeClass('Pneumonoultramicroscopicsilicovolcanoconiosis', 'portrait')).toBe('text-[8.3cqi]')
  })
})

describe('PosterCard', () => {
  it('is a link carrying its key, shape, progress and watched state', () => {
    drawn(<PosterCard shape="landscape" title="Sintel" subtitle="2010" progress={0.42} cardKey="movie:7" to="/movies/7" />)
    const card = screen.getByTestId('poster-card')

    expect(screen.getByRole('link').getAttribute('href')).toBe('/movies/7')
    expect(card.contains(screen.getByRole('link'))).toBe(true)
    expect(card.dataset.shape).toBe('landscape')
    expect(card.dataset.key).toBe('movie:7')
    expect(card.dataset.progress).toBe('0.42')
    expect(card.hasAttribute('data-watched')).toBe(false)
  })

  it('shows a check instead of progress once watched', () => {
    drawn(<PosterCard shape="portrait" title="Sintel" progress={0.42} watched to="/" />)
    const card = screen.getByTestId('poster-card')

    expect(card.hasAttribute('data-watched')).toBe(true)
    expect(card.hasAttribute('data-progress')).toBe(false)
    expect(screen.queryByRole('progressbar')).toBeNull()
  })

  it('falls back to a Title Card when its art fails', () => {
    const { container } = drawn(<PosterCard shape="portrait" title="Sintel" art="https://example.com/x.jpg" to="/" />)
    expect(container.querySelector('[data-slot="title-card"]')).toBeNull()

    fireEvent.error(screen.getByRole('img', { name: 'Sintel' }))
    expect(container.querySelector('[data-slot="title-card"]')).not.toBeNull()
  })

  it('offers play and options in the card, beside the link, not inside it', () => {
    const onPlay = vi.fn()
    const onOptions = vi.fn()
    drawn(<PosterCard shape="landscape" title="Sintel" to="/" onPlay={onPlay} onOptions={onOptions} />)

    fireEvent.click(screen.getByTestId('poster-card-play'))
    fireEvent.click(screen.getByTestId('poster-card-options'))

    expect(onPlay).toHaveBeenCalledOnce()
    expect(onOptions).toHaveBeenCalledOnce()
    expect(screen.getByRole('link').contains(screen.getByTestId('poster-card-play'))).toBe(false)
    expect(screen.getByTestId('poster-card').contains(screen.getByTestId('poster-card-play'))).toBe(true)
    expect(screen.getByTestId('poster-card').contains(screen.getByTestId('poster-card-options'))).toBe(true)
  })
})
