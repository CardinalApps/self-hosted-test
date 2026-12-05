import type { Meta, StoryObj } from '@storybook/react'
import { MemoryRouter } from 'react-router-dom'

import { artists, LONG_TITLE } from '../fixtures'
import { ArtistTile, ArtistTileSkeleton } from './ArtistTile'

const Board = () => (
  <div className="flex flex-col gap-l p-l">
    <ul aria-label="Artists in a list" className="m-0 flex max-w-[40rem] list-none flex-col p-0">
      {artists.slice(0, 5).map((name, i) => (
        <li key={name + i}><ArtistTile artistId={`a${i}`} name={name} to={`/artists/${i}`} numReleases={i + 1} numTracks={(i + 1) * 11} /></li>
      ))}
      <li><ArtistTile artistId="a-long" name={LONG_TITLE} to="/artists/long" numReleases={1} numTracks={1} /></li>
      <li><ArtistTile artistId="a-none" name="Unknown Artist" to="/artists/none" /></li>
      <li><ArtistTileSkeleton /></li>
    </ul>
    <ul aria-label="Artists in a grid" className="m-0 grid list-none grid-cols-2 gap-xs p-0 md:grid-cols-3">
      {artists.slice(5, 11).map((name, i) => (
        <li key={name + i}><ArtistTile artistId={`g${i}`} name={name} to={`/artists/g${i}`} numReleases={2} numTracks={24} /></li>
      ))}
    </ul>
  </div>
)

const meta = {
  title: 'Branded/Music/Artist tile',
  component: Board,
  decorators: [(Story) => <MemoryRouter><Story /></MemoryRouter>],
} satisfies Meta<typeof Board>

export default meta

export const States: StoryObj<typeof meta> = {}
