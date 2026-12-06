import type { Meta, StoryObj } from '@storybook/react'

import { CardinalApp } from '../../../lib/env/cardinal'
import { GeneralTab } from './GeneralTab'
import { ShortcutsTab } from './ShortcutsTab'

const meta = {
  title: 'Branded/Forms/SettingsTabs',
  component: GeneralTab,
  decorators: [(Story) => <div className="flex max-w-[40rem] flex-col p-l"><Story /></div>],
} satisfies Meta<typeof GeneralTab>

export default meta

type Story = StoryObj<typeof meta>

/** Every account-wide setting an app can offer, as Music offers them. */
export const General: Story = {
  args: {
    app: CardinalApp.MUSIC,
    settings: ['enable_glass', 'floating_playback_sidebar', 'open_apps_in_new_tab', 'enable_custom_context_menu', 'developer_mode'],
  },
}

/** Cinema's: no appearance settings, so no Appearance section. */
export const GeneralForCinema: Story = {
  args: { app: CardinalApp.CINEMA, settings: ['open_apps_in_new_tab', 'developer_mode'] },
}

/** The account's shortcut set, its bindings and the single-key option. */
export const Shortcuts: Story = {
  args: General.args,
  render: () => <ShortcutsTab app={CardinalApp.CINEMA} />,
}
