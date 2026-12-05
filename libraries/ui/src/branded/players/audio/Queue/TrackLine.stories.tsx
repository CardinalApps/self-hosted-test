import type { Meta, StoryObj } from '@storybook/react'

import { TrackLine } from './TrackLine'

const meta = {
  title: 'Branded/Players/Audio/TrackLine',
  component: TrackLine,
  args: { trackId: 'story-track', title: 'Spanish Flea', artist: 'Herb Alpert & The Tijuana Brass', duration: 127 },
  decorators: [(Story) => <ol className="m-0 w-[22rem] list-none bg-ground p-0"><li><Story /></li></ol>],
} satisfies Meta<typeof TrackLine>

export default meta

type Story = StoryObj<typeof meta>

export const Resting: Story = {}

export const LongTitle: Story = {
  args: { title: '2112: I. Overture / II. The Temples of Syrinx / III. Discovery', artist: 'Rush', duration: 1233 },
}

export const NoDuration: Story = { args: { duration: undefined } }
