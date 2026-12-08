import type { Meta, StoryObj } from '@storybook/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router-dom'

import { fakeCover, LONG_TITLE, StoryPlayers, StoryRatings } from '../fixtures'
import { TrackGhost, TrackRow, TrackRowSkeleton } from './TrackRow'

const Labelled = ({ label, children }: { label: string, children: ReactNode }) => (
  <div className="flex flex-col gap-2xs">
    <span className="type-label text-label">{label}</span>
    {children}
  </div>
)

const Board = ({ maxRating, half }: { maxRating: number, half?: boolean }) => (
  <StoryRatings maxRating={maxRating} half={half}>
    <StoryPlayers players={[
      { id: 'story-playing', trackId: 'story-track-playing', state: 'playing' },
      { id: 'story-paused', trackId: 'story-track-paused', state: 'paused' },
      { id: 'story-loading', trackId: 'story-track-loading', state: 'loading' },
    ]}
    >
      <div className="flex max-w-[60rem] flex-col gap-m p-l">
        <Labelled label="Rest, with a cover">
          <TrackRow trackId="story-track-1" title="Harvest Moon" artistName="Neil Young" artistTo="/artists/1" releaseTitle="Harvest Moon" releaseTo="/releases/1" duration={303} plays={12} art={fakeCover(30)} />
        </Labelled>
        <Labelled label="Favourite">
          <TrackRow trackId="story-track-2" title="Blue in Green" artistName="Miles Davis" releaseTitle="Kind of Blue" duration={337} plays={4} rating={1} art={fakeCover(210)} />
        </Labelled>
        <Labelled label="Rated 0.7">
          <TrackRow trackId="story-track-3" title="Teardrop" artistName="Massive Attack" releaseTitle="Mezzanine" duration={330} plays={1} rating={0.7} art={fakeCover(330)} />
        </Labelled>
        <Labelled label="Playing">
          <TrackRow trackId="story-track-playing" title="Avril 14th" artistName="Aphex Twin" releaseTitle="Drukqs" duration={125} plays={31} art={fakeCover(90)} />
        </Labelled>
        <Labelled label="Paused, current">
          <TrackRow trackId="story-track-paused" title="Pink Moon" artistName="Nick Drake" releaseTitle="Pink Moon" duration={124} plays={8} art={fakeCover(300)} />
        </Labelled>
        <Labelled label="Loading">
          <TrackRow trackId="story-track-loading" title="Hyperballad" artistName="Björk" releaseTitle="Post" duration={321} art={fakeCover(160)} />
        </Labelled>
        <Labelled label="Selected">
          <TrackRow trackId="story-track-4" title="Holocene" artistName="Bon Iver" releaseTitle="Bon Iver, Bon Iver" duration={336} selected art={fakeCover(120)} />
        </Labelled>
        <Labelled label="Unavailable">
          <TrackRow trackId="story-track-5" title="Archangel" artistName="Burial" artistTo="/artists/5" releaseTitle="Untrue" duration={238} unavailable art={fakeCover(260)} />
        </Labelled>
        <Labelled label="Long title, no cover">
          <TrackRow trackId="story-track-6" title={LONG_TITLE} artistName="An Orchestra With an Unusually Long Name and Several Guest Soloists" releaseTitle={LONG_TITLE} duration={4210} plays={2} />
        </Labelled>
        <Labelled label="On a release: numbered">
          <div className="flex flex-col">
            <TrackRow trackId="story-track-7" number={1} title="Svefn-g-englar" duration={604} plays={3} queueIds={['story-track-7', 'story-track-8']} />
            <TrackRow trackId="story-track-8" number={2} title="Starálfur" duration={406} plays={0} rating={1} queueIds={['story-track-8']} />
            <TrackRow trackId="story-track-paused" number={3} title="Flugufrelsarinn" duration={467} plays={5} />
          </div>
        </Labelled>
        <Labelled label="Loading rows">
          <div className="flex flex-col">
            <TrackRowSkeleton />
            <TrackRowSkeleton numbered />
          </div>
        </Labelled>
        <Labelled label="Empty list stand-in">
          <TrackGhost />
        </Labelled>
      </div>
    </StoryPlayers>
  </StoryRatings>
)

const meta = {
  title: 'Branded/Music/Track row',
  component: Board,
  decorators: [(Story) => <MemoryRouter><Story /></MemoryRouter>],
  parameters: { docs: { description: { component: 'Hover or tab to a row to see its play button, plays and rating.' } } },
} satisfies Meta<typeof Board>

export default meta

type Story = StoryObj<typeof meta>

// The default: one star, a favourite toggle.
export const Favourites: Story = { args: { maxRating: 1 } }

// Five stars, with halves: a pointer picks on the row, a keyboard or touch opens a list.
export const FiveStars: Story = { args: { maxRating: 5, half: true } }
