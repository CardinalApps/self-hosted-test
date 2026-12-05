import { useCallback, useEffect, useRef, useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react'
import { MemoryRouter } from 'react-router-dom'

import { gutter } from '../../../shell/Layout'
import { pageParamForView } from '../../../../hooks/useVirtualRows'
import type { InfinitePages, VirtualPagingOptions } from '../../../../hooks/useVirtualRows'
import { useAppSelector } from '../../../../hooks/useAppSelector'
import { layoutSelectors } from '../../../../store/slices/layout'
import { fakeCover, fakePages, fakeTracks } from '../fixtures'
import type { FakeTrack } from '../fixtures'
import { TrackRow, TrackRowSkeleton } from '../TrackRow'
import { VirtualList } from './VirtualList'

const TAKE = 40
const MAX_PAGES = 4
const covers = Array.from({ length: 12 }, (_, i) => fakeCover(i * 30))

/*
  An RTK infinite query's behaviour without a server: pages of 40, at most four held, a next and a
  previous page fetched after `latency` ms, and a first page that holds the saved view's start.
*/
const useFakeInfiniteQuery = (name: string, total: number, latency: number) => {
  const { [name]: saved } = useAppSelector(layoutSelectors.virtualViews)
  const [first] = useState(() => pageParamForView(saved, TAKE).skip)
  const [skips, setSkips] = useState<number[]>([])
  const [fetching, setFetching] = useState<'next' | 'previous' | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  useEffect(() => {
    timer.current = setTimeout(() => setSkips([first]), latency)
    return () => clearTimeout(timer.current)
  }, [first, latency])

  const fetchPage = useCallback((direction: 'next' | 'previous') => {
    setFetching(direction)
    timer.current = setTimeout(() => {
      setSkips((held) => {
        if (direction === 'next') {
          const skip = held[held.length - 1] + TAKE
          return skip >= total ? held : [...held, skip].slice(-MAX_PAGES)
        }
        const skip = held[0] - TAKE
        return skip < 0 ? held : [skip, ...held].slice(0, MAX_PAGES)
      })
      setFetching(null)
    }, latency)
  }, [latency, total])

  const data: InfinitePages<FakeTrack> | undefined = skips.length ? fakePages(fakeTracks, total, skips, TAKE) : undefined
  const paging: VirtualPagingOptions = {
    isSuccess: !!skips.length,
    hasNextPage: !!skips.length && skips[skips.length - 1] + TAKE < total,
    hasPreviousPage: !!skips.length && skips[0] > 0,
    fetchNextPage: () => fetchPage('next'),
    fetchPreviousPage: () => fetchPage('previous'),
    isFetchingNextPage: fetching === 'next',
    isFetchingPreviousPage: fetching === 'previous',
  }

  return { data, paging }
}

const Tracks = ({ name, total, latency }: { name: string, total: number, latency: number }) => {
  const { data, paging } = useFakeInfiniteQuery(name, total, latency)

  return (
    <div className={`py-l ${gutter}`}>
      <VirtualList
        virtualViewName={name}
        data={data}
        paging={paging}
        aria-label="Tracks"
        data-testid="tracks-list"
        placeholder={<TrackRowSkeleton />}
        renderItem={(track) => (
          <TrackRow
            trackId={track.musicTrackId}
            title={track.title}
            artistName={track.artist}
            artistTo="/artists/1"
            releaseTitle={track.release}
            releaseTo="/releases/1"
            duration={track.duration}
            plays={track.playCount}
            rating={track.rating}
            art={covers[track.hue % covers.length]}
          />
        )}
      />
    </div>
  )
}

const meta = {
  title: 'Branded/Music/Virtual list',
  component: Tracks,
  decorators: [(Story) => <MemoryRouter><Story /></MemoryRouter>],
  parameters: { docs: { description: { component: 'Scroll the page: only the rows near the screen are in it, and the query holds four pages of forty.' } } },
} satisfies Meta<typeof Tracks>

export default meta

type Story = StoryObj<typeof meta>

// A library the size of the real one, paged as the server pages it, with a little latency.
export const TwentyFourThousandTracks: Story = { args: { name: 'story:virtual-list', total: 24166, latency: 120 } }

// A short list, answered at once.
export const AFewTracks: Story = { args: { name: 'story:virtual-list-few', total: 12, latency: 0 } }
