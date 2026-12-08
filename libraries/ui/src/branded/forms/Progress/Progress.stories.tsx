import type { Meta, StoryObj } from '@storybook/react'

import { Progress } from './Progress'

const meta = {
  title: 'Branded/Forms/Progress',
  component: Progress,
  args: { label: 'Watched', value: 40 },
  decorators: [(Story) => <div className="flex max-w-[40ch] flex-col gap-m p-l"><Story /></div>],
} satisfies Meta<typeof Progress>

export default meta

type Story = StoryObj<typeof meta>

export const Bar: Story = {}

export const BarEmpty: Story = { args: { value: 0 } }

export const BarDone: Story = { args: { value: 100 } }

export const BarIndeterminate: Story = { args: { label: 'Scanning the library', value: null } }

export const Ring: Story = {
  render: (args) => (
    <p className="flex items-center gap-xs type-title text-text">
      <Progress {...args} shape="ring" />
      <Progress {...args} shape="ring" value={75} />
      <Progress {...args} shape="ring" value={100} />
      <Progress {...args} shape="ring" value={null} label="Loading" />
    </p>
  ),
}

/** A resume bar over a poster: the track sits on the scrim so it reads on any artwork. */
export const OnArtwork: Story = {
  render: (args) => (
    <div className="flex gap-s">
      {[12, 55, 92].map((value) => (
        <div key={value} className="relative flex aspect-media-poster w-[12ch] items-end overflow-hidden rounded-thumbnail bg-data-sequential-3 p-2xs">
          <Progress {...args} value={value} surface="media" />
        </div>
      ))}
      <div className="relative flex aspect-media-poster w-[12ch] items-center justify-center overflow-hidden rounded-thumbnail bg-data-sequential-6 type-display-m">
        <Progress {...args} shape="ring" value={60} surface="media" />
      </div>
    </div>
  ),
}
