import type { Meta, StoryObj } from '@storybook/react'

import { Visualizer } from './Visualizer'

const meta = {
  title: 'Branded/Players/Audio/Visualizer',
  component: Visualizer,
  decorators: [(Story) => <div className="w-[20rem] bg-ground p-s"><Story /></div>],
} satisfies Meta<typeof Visualizer>

export default meta

type Story = StoryObj<typeof meta>

/** No artwork: the note on the square. Pressing it moves on to the visualizers, with nothing playing to drive them. */
export const NoArtwork: Story = {}
