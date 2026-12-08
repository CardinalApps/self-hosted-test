import type { Meta, StoryObj } from '@storybook/react'
import { MemoryRouter } from 'react-router-dom'

import { gutter } from '../../shell/Layout'
import { PosterCard } from '../PosterCard'
import { fakeArt, titles } from '../PosterCard/fixtures'
import type { InfinitePages } from '../../../hooks/useVirtualRows'
import { VirtualGrid } from './VirtualGrid'

type Movie = { id: number, title: string }

const TOTAL = 1200

const movies = (skip: number, take: number): Movie[] => Array.from({ length: take }, (_, i) => ({
  id: skip + i,
  title: `${titles[(skip + i) % titles.length]} ${skip + i + 1}`,
}))

const noop = () => {}

const still = { isSuccess: true, hasNextPage: false, hasPreviousPage: false, fetchNextPage: noop, fetchPreviousPage: noop, isFetchingNextPage: false, isFetchingPreviousPage: false }

const Grid = ({ data, name }: { data: InfinitePages<Movie>, name: string }) => (
  <div className={`py-l ${gutter}`}>
    <VirtualGrid
      virtualViewName={name}
      shape="portrait"
      data={data}
      paging={still}
      aria-label="Movies"
      renderItem={(movie) => (
        <PosterCard shape="portrait" cardKey={`movie:${movie.id}`} title={movie.title} art={movie.id % 4 === 2 ? null : fakeArt(movie.title, 'portrait', movie.id * 24)} to={`/movies/${movie.id}`} />
      )}
    />
  </div>
)

const meta = {
  title: 'Branded/Media/VirtualGrid',
  component: Grid,
  decorators: [(Story) => <MemoryRouter><Story /></MemoryRouter>],
} satisfies Meta<typeof Grid>

export default meta

// Every movie cached: scroll the page, and only the rows near the screen are in it.
export const AThousandMovies: StoryObj<typeof meta> = {
  args: { name: 'story:virtual-grid', data: { pages: [[movies(0, TOTAL), TOTAL]], pageParams: [{ skip: 0, take: TOTAL }] } },
}

// The query holds two pages from the 81st movie: the rows before them wait as skeleton cards.
export const AWindowOfPages: StoryObj<typeof meta> = {
  args: {
    name: 'story:virtual-grid-window',
    data: { pages: [[movies(80, 40), TOTAL], [movies(120, 40), TOTAL]], pageParams: [{ skip: 80, take: 40 }, { skip: 120, take: 40 }] },
  },
}
