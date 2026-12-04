import type { Meta, StoryObj } from '@storybook/react'
import { MemoryRouter } from 'react-router-dom'

import { gutter } from '../../shell/Layout'
import { PosterCard } from '../PosterCard'
import { fakeArt, LONG_TITLE, titles } from '../PosterCard/fixtures'
import { PosterGrid } from '../PosterGrid'
import { Shelf } from './Shelf'

const noop = () => {}

const Shelves = () => (
  <div className={`flex flex-col gap-l py-l ${gutter}`}>
    <Shelf title="Continue Watching" shape="landscape" shelfId="continue-watching">
      {titles.slice(0, 6).map((title, i) => (
        <PosterCard key={title} shape="landscape" title={title} subtitle={String(2006 + i)} art={fakeArt(title, 'landscape', i * 36)} progress={(i + 1) / 8} to={`/movies/${i}`} onPlay={noop} />
      ))}
    </Shelf>
    <Shelf title="Recently Added Movies" shape="portrait" shelfId="recent-movies">
      {titles.map((title, i) => (
        <PosterCard key={title} shape="portrait" title={title} subtitle={String(2006 + i)} art={i % 3 === 1 ? null : fakeArt(title, 'portrait', i * 36)} watched={i === 0} to={`/movies/${i}`} />
      ))}
    </Shelf>
    <Shelf title="Recently Added TV" shape="landscape" loading shelfId="recent-tv" />
    <Shelf title="Recently Added TV" shape="landscape" retry={{ message: "Couldn't reach the Media Server at media.example.com", onRetry: noop }} />
    <Shelf title={LONG_TITLE} shape="portrait">
      {titles.slice(0, 2).map((title) => <PosterCard key={title} shape="portrait" title={title} to="/" />)}
    </Shelf>
  </div>
)

const Grid = ({ loading }: { loading: boolean }) => (
  <div className={`py-l ${gutter}`}>
    <PosterGrid shape="portrait" loading={loading} aria-label="Movies">
      {[...titles, ...titles].map((title, i) => (
        <PosterCard key={i} shape="portrait" title={title} art={i % 4 === 2 ? null : fakeArt(title, 'portrait', i * 24)} watched={i === 3} progress={i === 5 ? 0.3 : undefined} to={`/movies/${i}`} />
      ))}
    </PosterGrid>
  </div>
)

const meta = {
  title: 'Branded/Media/Shelf',
  component: Shelves,
  decorators: [(Story) => <MemoryRouter><Story /></MemoryRouter>],
} satisfies Meta<typeof Shelves>

export default meta

export const EveryState: StoryObj<typeof meta> = {}

export const LibraryGrid: StoryObj<typeof Grid> = { render: () => <Grid loading={false} /> }

export const LibraryGridLoading: StoryObj<typeof Grid> = { render: () => <Grid loading /> }
