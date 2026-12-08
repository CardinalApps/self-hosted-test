import type { CSSProperties } from 'react'
import type { Meta } from '@storybook/react'

import TheaterCard from './TheaterCard'

const meta = {
  title: 'Interaction/TheaterCard',
  component: TheaterCard,
  argTypes: {},
} satisfies Meta<typeof TheaterCard>

const stage: CSSProperties = {
  minHeight: '100vh',
  padding: 60,
  display: 'flex',
  flexWrap: 'wrap-reverse',
  flexDirection: 'row-reverse',
  alignContent: 'center',
  gap: 20,
  background: 'linear-gradient(180deg, #1a1b20 0%, #0a0a0c 100%)',
}

const previews = [
  '/sample/images/original/stonehenge.jpg',
  '/sample/images/original/waves.jpg',
  '/sample/images/original/jellyfish.jpg',
]

export const Empty = () => (
  <div style={stage}>
    <TheaterCard empty />
  </div>
)

export const Playing = () => (
  <div style={stage}>
    <TheaterCard previews={previews} title="Tears of Steel" subtitle="Sam, Priya and Leo" />
  </div>
)

// Theaters start at the far right and fill leftward, wrapping upward when the stage runs out of room
export const ThreeTheaters = () => (
  <div style={stage}>
    <TheaterCard previews={previews} title="Tears of Steel" subtitle="Sam, Priya and Leo" />
    <TheaterCard previews={[...previews].reverse()} title="Sprite Fright" subtitle="Kai" />
    <TheaterCard previews={previews.slice(1)} title="Caminandes S01E02" subtitle="Nora and Jules" />
  </div>
)

export const ReducedPreviews = () => (
  <div style={stage}>
    <TheaterCard previews={previews.slice(0, 1)} title="Spring" />
  </div>
)

export default meta
