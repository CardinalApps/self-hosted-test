import type { Meta, StoryObj } from '@storybook/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router-dom'

import { fakeCover, LONG_TITLE, StoryPlayers } from '../fixtures'
import { ReleaseCard, ReleaseCardSkeleton, ReleaseGhost } from './ReleaseCard'

const tracks = (prefix: string, n = 4) => Array.from({ length: n }, (_, i) => ({ musicTrackId: `${prefix}-${i + 1}`, trackNumber: n - i }))

const Cell = ({ label, children }: { label: string, children: ReactNode }) => (
  <figure className="m-0 flex w-[11rem] flex-col gap-xs">
    {children}
    <figcaption className="type-label text-label">{label}</figcaption>
  </figure>
)

const Board = () => (
  <StoryPlayers players={[
    { id: 'story-release-playing', trackId: 'playing-2', state: 'playing' },
    { id: 'story-release-paused', trackId: 'paused-1', state: 'paused' },
  ]}
  >
    <div className="flex flex-wrap gap-m p-l">
      <Cell label="Rest"><ReleaseCard releaseId="r1" title="Kind of Blue" to="/releases/1" artistName="Miles Davis" artistTo="/artists/1" year={1959} tracks={tracks('rest')} art={fakeCover(210)} /></Cell>
      <Cell label="Playing"><ReleaseCard releaseId="r2" title="Mezzanine" to="/releases/2" artistName="Massive Attack" artistTo="/artists/2" year={1998} tracks={tracks('playing')} art={fakeCover(330)} /></Cell>
      <Cell label="Paused"><ReleaseCard releaseId="r3" title="Pink Moon" to="/releases/3" artistName="Nick Drake" year={1972} tracks={tracks('paused')} art={fakeCover(300)} /></Cell>
      <Cell label="No cover"><ReleaseCard releaseId="r4" title="Drukqs" to="/releases/4" artistName="Aphex Twin" artistTo="/artists/4" tracks={tracks('nocover')} art={null} /></Cell>
      <Cell label="Long title"><ReleaseCard releaseId="r5" title={LONG_TITLE} to="/releases/5" artistName="An Orchestra With an Unusually Long Name" artistTo="/artists/5" year={2011} tracks={tracks('long')} art={fakeCover(40)} /></Cell>
      <Cell label="No tracks, no Play"><ReleaseCard releaseId="r6" title="Untrue" to="/releases/6" artistName="Burial" art={fakeCover(260)} /></Cell>
      <Cell label="Loading"><ReleaseCardSkeleton /></Cell>
      <Cell label="Empty shelf stand-in"><ReleaseGhost /></Cell>
    </div>
  </StoryPlayers>
)

const meta = {
  title: 'Branded/Music/Release card',
  component: Board,
  decorators: [(Story) => <MemoryRouter><Story /></MemoryRouter>],
  parameters: { docs: { description: { component: 'Hover or tab to a card to see Play.' } } },
} satisfies Meta<typeof Board>

export default meta

export const States: StoryObj<typeof meta> = {}
