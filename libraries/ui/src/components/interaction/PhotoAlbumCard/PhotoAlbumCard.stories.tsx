import type { Meta } from '@storybook/react'
import { MemoryRouter, Link } from 'react-router-dom'

import PhotoAlbumCard from './PhotoAlbumCard'
import { RouterContext } from '../../../context/router'

const meta = {
  title: 'Interaction/PhotoAlbumCard',
  component: PhotoAlbumCard,
  argTypes: {},
} satisfies Meta<typeof PhotoAlbumCard>

const SAMPLES = [
  '/sample/images/thumbs/birb.jpg',
  '/sample/images/thumbs/jellyfish.jpg',
  '/sample/images/thumbs/guitar.jpg',
  '/sample/images/thumbs/car.jpg',
  '/sample/images/thumbs/plant.jpg',
  '/sample/images/thumbs/stonehenge.jpg',
  '/sample/images/thumbs/waves.jpg',
  '/sample/images/thumbs/lamp.jpg',
  '/sample/images/thumbs/book.jpg',
  '/sample/images/thumbs/face.jpg',
]

const Frame = ({ children }) => (
  <MemoryRouter>
    <RouterContext.Provider value={{ Link } as never}>
      <div style={{ display: 'flex', gap: '30px', flexWrap: 'wrap', padding: '30px' }}>
        {children}
      </div>
    </RouterContext.Provider>
  </MemoryRouter>
)

export const Default = () => (
  <Frame>
    <PhotoAlbumCard
      name="Iceland 2024"
      photoAlbumId="iceland-2024"
      albumLink="/albums/1"
      numEntries={128}
      sizeInBytes={734003200}
      overrideCovers={SAMPLES}
    />
  </Frame>
)

/**
 * The pile spreads out and the photos shrink as more of them are sampled. The
 * placement is seeded off the album, so each card keeps its own arrangement.
 */
export const PileSizes = () => (
  <Frame>
    {[0, 1, 3, 5, 10].map((count) => (
      <PhotoAlbumCard
        key={count}
        name={`${count} sampled`}
        photoAlbumId={`pile-of-${count}`}
        albumLink="/albums/1"
        numEntries={count}
        sizeInBytes={count * 2411724}
        overrideCovers={SAMPLES.slice(0, count)}
      />
    ))}
  </Frame>
)

/**
 * Every pile size at once. The seed control re-rolls each pile's arrangement —
 * placement is deterministic per seed, so scrub seeds to art-direct a look
 * rather than nudging individual tiles.
 */
export const AllCounts = (args: { seed: string }) => (
  <Frame>
    {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((count) => (
      <PhotoAlbumCard
        key={`${count}-${args.seed}`}
        name={`${count} photos`}
        photoAlbumId={`${args.seed}-${count}`}
        albumLink="/albums/1"
        numEntries={count}
        sizeInBytes={count * 2411724}
        overrideCovers={SAMPLES.slice(0, count)}
      />
    ))}
  </Frame>
)
AllCounts.args = { seed: 'roll-1' }
AllCounts.argTypes = { seed: { control: 'text' } }

/**
 * An album with no photos yet gets a single blank sheet rather than a pile.
 */
export const Empty = () => (
  <Frame>
    <PhotoAlbumCard
      name="Nothing in here yet"
      photoAlbumId="nothing-in-here-yet"
      albumLink="/albums/2"
      numEntries={0}
      sizeInBytes={0}
    />
  </Frame>
)

export const WithPeople = () => (
  <Frame>
    <PhotoAlbumCard
      name="Birthday"
      photoAlbumId="birthday"
      albumLink="/albums/3"
      numEntries={42}
      sizeInBytes={98566144}
      overrideCovers={SAMPLES.slice(0, 3)}
      peopleNames={['Ada', 'Grace', 'Alan']}
    />
  </Frame>
)

export const LongName = () => (
  <Frame>
    <PhotoAlbumCard
      name="A photo album with a name far longer than the card is wide"
      photoAlbumId="a-photo-album-with-a-long-name"
      albumLink="/albums/4"
      numEntries={1}
      sizeInBytes={3145728}
      overrideCovers={SAMPLES.slice(0, 1)}
    />
  </Frame>
)

export default meta
