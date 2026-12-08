import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'

import { store } from '../../../store'
import { audioSelectors } from '../../../store/slices/music'
import { ratingForStars, ratingStars, starFill } from '../../../components/interaction/MusicTrack/useTrackRating'
import { releaseCardPlayIds, releaseCoverSize } from '../../../components/interaction/MusicRelease/releaseCard'
import { beadSizes } from '../../../components/layout/Beads/beadSizes'
import { blockShadeSteps } from '../../../components/interaction/DiskMap/useDiskMapSweep'
import { Shelf } from '../Shelf'
import { fakePages, fakeTracks, StoryPlayers } from './fixtures'
import { PlayToggle } from './playback'
import type { PlayToggleProps } from './playback'
import { TrackRow, TrackRowSkeleton } from './TrackRow'
import { VirtualList } from './VirtualList'

afterEach(cleanup)

describe('rating stars', () => {
  it('rounds up to a half so any rating shows', () => {
    expect(ratingStars(null, 5)).toBe(0)
    expect(ratingStars(0.2, 5)).toBe(1)
    expect(ratingStars(0.21, 5)).toBe(1.5)
    expect(ratingStars(1, 1)).toBe(1)
    expect(ratingStars(0.6, 1)).toBe(0.5)
  })

  it('clears when the rating held is pressed again', () => {
    expect(ratingForStars(3, 0.6, 5)).toBeNull()
    expect(ratingForStars(4, 0.6, 5)).toBe(0.8)
    expect(ratingForStars(1, null, 1)).toBe(1)
    expect(ratingForStars(1, 1, 1)).toBeNull()
  })

  it('fills whole and half stars', () => {
    expect([1, 2, 3].map((star) => starFill(1.5, star))).toEqual(['full', 'half', 'empty'])
  })
})

describe('lifted helpers', () => {
  it('plays a release in track-number order', () => {
    expect(releaseCardPlayIds([{ musicTrackId: 'b', trackNumber: 2 }, { musicTrackId: 'a', trackNumber: 1 }, { trackNumber: 3 }])).toEqual(['a', 'b'])
    expect(releaseCoverSize(220)).toBe('medium_nocrop')
    expect(releaseCoverSize(160)).toBe('small_nocrop')
  })

  it('sizes beads against the row', () => {
    expect(beadSizes([{ value: 1 }, { value: 3 }, { value: 0 }], 10, 3)).toEqual([10, 30, 10])
    expect(beadSizes([{ value: 2 }, { value: 2 }], 10, 3)).toEqual([10, 10])
  })

  it('walks the shade steps per group', () => {
    expect(blockShadeSteps([{ groupId: 'a' }, { groupId: 'a' }, { groupId: 'b' }, { groupId: 'a' }])).toEqual([0, 1, 0, 2])
  })
})

const renderWithStore = (ui: React.ReactElement) => render(<Provider store={store}><MemoryRouter>{ui}</MemoryRouter></Provider>)

describe('TrackRow', () => {
  it('shows the playing track and pauses it', async () => {
    renderWithStore(
      <StoryPlayers players={[{ id: 'test-player', trackId: 't1', state: 'playing' }]}>
        <TrackRow trackId="t1" title="Teardrop" art={null} />
      </StoryPlayers>,
    )
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)))

    const row = screen.getByTestId('track-row')
    expect(row.dataset.status).toBe('playing')
    expect(row.getAttribute('aria-current')).toBe('true')

    fireEvent.click(screen.getByRole('button', { name: 'Pause Teardrop' }))
    expect(audioSelectors.players(store.getState())['test-player'].state).toBe('paused')
  })

  it('is inert when unavailable', () => {
    renderWithStore(<TrackRow trackId="t2" title="Archangel" unavailable art={null} />)

    expect(screen.getByRole('button', { name: 'Play Archangel' }).hasAttribute('disabled')).toBe(true)
    expect(screen.queryByTestId('track-rating')).toBeNull()
  })

  it('stays focused and ignores presses while loading', async () => {
    renderWithStore(
      <StoryPlayers players={[{ id: 'loading-player', trackId: 't5', state: 'loading' }]}>
        <TrackRow trackId="t5" title="Angel" art={null} />
      </StoryPlayers>,
    )
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)))

    const button = screen.getByRole('button', { name: 'Loading Angel' })
    button.focus()
    fireEvent.click(button)

    expect(button.hasAttribute('disabled')).toBe(false)
    expect(button.getAttribute('aria-disabled')).toBe('true')
    expect(document.activeElement).toBe(button)
    expect(audioSelectors.players(store.getState())['loading-player']).toBeDefined()
  })

  it('names the favorite button after its track', () => {
    renderWithStore(<TrackRow trackId="t6" title="Mezzanine" art={null} />)

    expect(screen.getByRole('button', { name: 'Favorite Mezzanine' })).toBeTruthy()
  })

  it('shows no play count for a track never played', () => {
    const { container } = renderWithStore(
      <>
        <TrackRow trackId="t7" title="Never" plays={0} art={null} />
        <TrackRow trackId="t8" title="Twice" plays={2} art={null} />
      </>,
    )
    const [never, twice] = [...container.querySelectorAll('[data-slot="track-row"]')]

    expect(never.textContent).not.toContain('0')
    expect(twice.textContent).toContain('2 plays')
  })

  it('keeps every cell when a duration is unknown, so columns line up', () => {
    const { container } = renderWithStore(
      <>
        <TrackRow trackId="t3" title="Known" artistName="A" releaseTitle="R" duration={120} art={null} />
        <TrackRow trackId="t4" title="Unknown" artistName="A" releaseTitle="R" duration={null} art={null} />
      </>,
    )
    const [known, unknown] = [...container.querySelectorAll('[data-slot="track-row"]')]

    expect(unknown.children.length).toBe(known.children.length)
  })
})

describe('PlayToggle on a touch screen', () => {
  const idle = { status: 'idle', toggle: () => {} } as unknown as PlayToggleProps['playback']
  const layers = (props: Partial<PlayToggleProps>) => {
    const { container } = renderWithStore(<PlayToggle playback={idle} title="Dummy" reveal="" conceal="" {...props} />)
    return {
      icon: container.querySelector('[data-slot="play-toggle-icon"]')?.className ?? '',
      rest: container.querySelector('[data-slot="play-toggle-rest"]')?.className ?? '',
    }
  }

  it('shows Play over a cover, which has nothing else at rest', () => {
    const { icon, rest } = layers({})

    expect(icon).toContain('pointer-coarse:opacity-100')
    expect(rest).toContain('pointer-coarse:opacity-0')
  })

  it('keeps a row\'s number', () => {
    expect(layers({ rest: <span>3</span> }).icon).not.toContain('pointer-coarse')
    expect(layers({ touch: 'rest' }).icon).not.toContain('pointer-coarse')
  })

  it('keeps the level bars of what is playing', () => {
    const paused = { status: 'paused', toggle: () => {} } as unknown as PlayToggleProps['playback']

    expect(layers({ playback: paused }).icon).not.toContain('pointer-coarse')
  })
})

describe('Shelf', () => {
  it('stands the caller\'s skeleton in while loading', () => {
    renderWithStore(<Shelf title="Hot" shape="square" loading skeletons={2} skeleton={<TrackRowSkeleton />} />)

    expect(document.querySelectorAll('[data-slot="track-row-skeleton"]').length).toBe(2)
  })
})

describe('VirtualList', () => {
  const noop = () => {}
  const paging = { isSuccess: true, hasNextPage: true, hasPreviousPage: false, fetchNextPage: noop, fetchPreviousPage: noop, isFetchingNextPage: false, isFetchingPreviousPage: false }

  it('renders a window of a long list and placeholders outside the cached pages', () => {
    renderWithStore(
      <VirtualList
        virtualViewName="test:virtual-list"
        data={fakePages(fakeTracks, 24000, [0], 40)}
        paging={paging}
        aria-label="Tracks"
        placeholder={<div data-testid="placeholder" />}
        renderItem={(track) => <div data-testid="row">{track.title}</div>}
      />,
    )

    const list = screen.getByRole('list', { name: 'Tracks' })
    expect(list.dataset.total).toBe('24000')
    expect(screen.getAllByRole('listitem').length).toBeLessThan(100)
    expect(screen.getAllByRole('listitem')[0].getAttribute('aria-setsize')).toBe('24000')
  })

  it('leaves Home and End inert inside the list', () => {
    renderWithStore(
      <VirtualList
        virtualViewName="test:virtual-list-keys"
        data={fakePages(fakeTracks, 24000, [0], 40)}
        paging={paging}
        aria-label="Tracks"
        placeholder={<div />}
        renderItem={(track) => <button type="button">{track.title}</button>}
      />,
    )
    const [first] = screen.getAllByRole('listitem')
    const button = first.querySelector('button') as HTMLButtonElement
    button.focus()

    expect(fireEvent.keyDown(button, { key: 'End' })).toBe(false)
    expect(fireEvent.keyDown(button, { key: 'Home' })).toBe(false)
    expect(document.activeElement).toBe(button)
  })
})
