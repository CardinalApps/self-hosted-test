import type { Meta, StoryObj } from '@storybook/react'

import { Switch } from './Switch'

const meta = {
  title: 'Branded/Forms/Switch',
  component: Switch,
  args: { label: 'Autoplay the next episode' },
  decorators: [(Story) => <div className="flex max-w-[48ch] flex-col gap-m p-l"><Story /></div>],
} satisfies Meta<typeof Switch>

export default meta

type Story = StoryObj<typeof meta>

export const Off: Story = {}

export const On: Story = { args: { defaultChecked: true } }

export const WithHelp: Story = { args: { defaultChecked: true, help: 'Starts the next episode a few seconds after one ends.' } }

export const DisabledOff: Story = { args: { disabled: true } }

export const DisabledOn: Story = { args: { disabled: true, defaultChecked: true } }

/** Rows of a settings list. */
export const List: Story = {
  render: () => (
    <div className="flex flex-col gap-s">
      <Switch label="Autoplay the next episode" defaultChecked />
      <Switch label="Show subtitles" help="Uses the first subtitle track in your language." />
      <Switch label="Skip intros" disabled />
    </div>
  ),
}
