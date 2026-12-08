import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Provider } from 'react-redux'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

import { store } from '../../../store'
import { layoutActions } from '../../../store/slices/layout'
import { VirtualGrid } from './VirtualGrid'

const noop = () => {}
const paging = { isSuccess: true, hasNextPage: true, hasPreviousPage: true, fetchNextPage: noop, fetchPreviousPage: noop, isFetchingNextPage: false, isFetchingPreviousPage: false }

const drawn = (skip: number, shape: 'portrait' | 'square' = 'portrait', placeholder?: ReactNode) => render(
  <Provider store={store}>
    <VirtualGrid
      virtualViewName="test:virtual-grid"
      shape={shape}
      placeholder={placeholder}
      aria-label="Movies"
      data={{ pages: [[[{ id: skip }, { id: skip + 1 }], 50]], pageParams: [{ skip, take: 2 }] }}
      paging={paging}
      renderItem={(item, index) => <a href={`/movies/${item.id}`} data-testid="cell">{`${item.id}@${index}`}</a>}
    />
  </Provider>,
)

// jsdom lays nothing out: every card and row is drawn 100px tall.
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(DOMRect.fromRect({ x: 0, y: 0, width: 300, height: 100 }))
})

afterEach(() => {
  vi.restoreAllMocks()
  cleanup()
  store.dispatch(layoutActions.removeAllVirtualViews())
})

describe('VirtualGrid', () => {
  it('is a list of the whole library, numbering each card in it', () => {
    drawn(0)
    const list = screen.getByRole('list', { name: 'Movies' })
    const items = screen.getAllByRole('listitem')
    expect(list).toBeTruthy()
    expect(items[0].getAttribute('aria-posinset')).toBe('1')
    expect(items[0].getAttribute('aria-setsize')).toBe('50')
  })

  it('draws the cached items at their place in the list, and skeletons for the rest', () => {
    drawn(1)
    expect(screen.getAllByTestId('cell').map((cell) => cell.textContent)).toEqual(['1@1', '2@2'])
    const first = screen.getAllByRole('listitem')[0]
    expect(first.querySelector('[data-slot="poster-card-skeleton"]')).not.toBeNull()
  })

  it('draws square skeletons for album covers, or the placeholder it is given', () => {
    drawn(1, 'square')
    expect(screen.getAllByRole('listitem')[0].querySelector('[data-slot="square-card-skeleton"]')).not.toBeNull()
    cleanup()
    drawn(1, 'square', <span data-testid="own-skeleton" />)
    expect(screen.getAllByRole('listitem')[0].querySelector('[data-testid="own-skeleton"]')).not.toBeNull()
  })

  it('moves focus card to card on the arrow keys, and not past the cards that have come', () => {
    drawn(1)
    const [one, two] = screen.getAllByTestId('cell')
    two.focus()
    fireEvent.keyDown(two, { key: 'ArrowUp' })
    expect(document.activeElement).toBe(one)
    fireEvent.keyDown(one, { key: 'ArrowUp' })
    expect(document.activeElement).toBe(one)
  })

  it('saves where it is under its name', () => {
    drawn(0)
    expect(store.getState().layout.virtualViews['test:virtual-grid']?.total).toBe(50)
  })
})
