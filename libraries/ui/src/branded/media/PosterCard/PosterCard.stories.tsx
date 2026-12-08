import type { Meta, StoryObj } from '@storybook/react'
import { MemoryRouter } from 'react-router-dom'

import { PosterCard, PosterCardSkeleton } from './PosterCard'
import { fakeArt, LONG_TITLE, titles } from './fixtures'

const noop = () => {}

const Board = ({ shape }: { shape: 'portrait' | 'landscape' }) => {
  const width = shape === 'portrait' ? 'w-[15rem]' : 'w-[25rem]'
  const cell = (label: string, card: React.ReactNode) => (
    <figure className={`m-0 flex flex-col gap-xs ${width}`}>
      {card}
      <figcaption className="type-label text-label">{label}</figcaption>
    </figure>
  )

  return (
    <div className="flex flex-wrap gap-l p-l">
      {cell('Rest, with art', <PosterCard shape={shape} title={titles[0]} subtitle="2008" art={fakeArt(titles[0], shape)} to="/movies/1" cardKey="movie:1" />)}
      {cell('Title Card', <PosterCard shape={shape} title={titles[1]} subtitle="2010" to="/movies/2" />)}
      {cell('Progress', <PosterCard shape={shape} title={titles[2]} subtitle="2012" art={fakeArt(titles[2], shape, 200)} progress={0.42} to="/movies/3" />)}
      {cell('Watched', <PosterCard shape={shape} title={titles[3]} subtitle="2006" art={fakeArt(titles[3], shape, 280)} watched to="/movies/4" />)}
      {cell('Badge', <PosterCard shape={shape} title={titles[4]} subtitle="S1, E2" badge="Up next" progress={0.1} to="/tv/5" />)}
      {cell('Play and options', <PosterCard shape={shape} title={titles[5]} subtitle="2019" art={fakeArt(titles[5], shape, 120)} watched to="/movies/6" onPlay={noop} onOptions={noop} />)}
      {cell('Missing art (broken URL)', <PosterCard shape={shape} title={titles[6]} subtitle="2020" art="data:image/png;base64,broken" to="/movies/7" />)}
      {cell('Long title, Title Card', <PosterCard shape={shape} title={LONG_TITLE} subtitle="A subtitle that goes on for far too long to fit" to="/movies/8" />)}
      {cell('Long title, art', <PosterCard shape={shape} title={LONG_TITLE} subtitle="A subtitle that goes on for far too long to fit" art={fakeArt('Long', shape, 60)} to="/movies/9" captions />)}
      {cell('Loading', <PosterCardSkeleton shape={shape} />)}
    </div>
  )
}

const meta = {
  title: 'Branded/Media/Poster card',
  component: Board,
  decorators: [(Story) => <MemoryRouter><Story /></MemoryRouter>],
  parameters: { docs: { description: { component: 'Tab to a card to see its focus ring.' } } },
} satisfies Meta<typeof Board>

export default meta

type Story = StoryObj<typeof meta>

export const Portrait: Story = { args: { shape: 'portrait' } }

export const Landscape: Story = { args: { shape: 'landscape' } }
