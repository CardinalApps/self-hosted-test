import type { Meta, StoryObj } from '@storybook/react'
import { FilmSlateIcon } from '@cardinalapps/branding/icon'

import { StateView } from './StateView'

const noop = () => {}

const meta = {
  title: 'Branded/Feedback/State view',
  decorators: [(Story) => <div className="flex min-h-[40rem] flex-col p-l"><Story /></div>],
} satisfies Meta

export default meta

type Story = StoryObj

export const Loading: Story = { render: () => <StateView kind="loading" /> }

export const Empty: Story = { render: () => <StateView kind="empty" icon={FilmSlateIcon} title="No movies yet" message="Movies added to this server show up here." /> }

export const Unreachable: Story = { render: () => <StateView kind="error" state="unreachable" title="Couldn't load movies" message="Couldn't reach the Media Server at media.example.com" onRetry={noop} /> }

export const Answered: Story = { render: () => <StateView kind="error" title="Couldn't load movies" message="The Media Server answered 500" onRetry={noop} /> }

export const Forbidden: Story = { render: () => <StateView kind="error" state="forbidden" title="Not available to your account" message="Your account on Basement can't use movies. The server's owner can change that." /> }
