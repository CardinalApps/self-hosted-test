import type { Meta, StoryObj } from '@storybook/react'
import { Button } from '@cardinalapps/branding/button'
import { FilmSlateIcon, MagnifyingGlassIcon, PopcornIcon } from '@cardinalapps/branding/icon'

import { EmptyState } from './EmptyState'

const meta = {
  title: 'Branded/Feedback/EmptyState',
  component: EmptyState,
  args: {
    icon: FilmSlateIcon,
    title: 'No films yet',
    children: 'Films appear here once the server has scanned a library with films in it.',
  },
  decorators: [(Story) => <div className="p-l"><Story /></div>],
} satisfies Meta<typeof EmptyState>

export default meta

type Story = StoryObj<typeof meta>

export const Page: Story = {}

export const WithAction: Story = {
  args: { action: <Button intent="primary">Add a library</Button> },
}

export const Inline: Story = {
  args: {
    size: 'inline',
    icon: PopcornIcon,
    title: 'Nothing to continue',
    children: 'Films and episodes you start show up here.',
  },
}

export const NoResults: Story = {
  args: {
    icon: MagnifyingGlassIcon,
    title: 'No results',
    children: 'Nothing matches “a title long enough to wrap onto a second line of the empty state”.',
  },
}

export const TitleOnly: Story = { args: { icon: undefined, children: undefined } }
