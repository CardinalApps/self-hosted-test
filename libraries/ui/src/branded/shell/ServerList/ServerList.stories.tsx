import type { Meta, StoryObj } from '@storybook/react'

import { CardinalSiteLink, GateFrame } from '../GateFrame'
import { CloudAccount, ServerList } from './ServerList'
import type { CardinalSignInState, ServerListProps } from './ServerList'
import { accountRows, demoRow, sections, serverRow, LONG_NAME } from './fixtures'
import type { MyServersState } from '../../../components/features/CloudGate/phase'

const noop = () => {}

type Args = {
  mine: MyServersState,
  signIn?: CardinalSignInState,
  rows?: ServerListProps['sections']['mine']['rows'],
  demo?: boolean,
  account?: string,
}

const Page = ({ mine, signIn = 'idle', rows = accountRows, demo = true, account }: Args) => (
  <GateFrame app={{ name: 'Cardinal Cinema' }} aside={<CloudAccount name={account} />} footer={<CardinalSiteLink />}>
    <ServerList
      sections={sections(mine, rows, demo ? demoRow() : null)}
      signIn={{ state: signIn, onSignIn: noop }}
      onChoose={noop}
      onSwitchUser={noop}
      canSwitchUser={(row) => !row.demo && row.connectable}
      onRetryServers={noop}
    />
  </GateFrame>
)

const meta = {
  title: 'Branded/Shell/Login/Server list',
  component: Page,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof Page>

export default meta

type Story = StoryObj<typeof meta>

export const Bootstrapping: Story = { args: { mine: 'bootstrapping' } }

export const SignedOut: Story = { args: { mine: 'signed-out' } }

export const SignInOpen: Story = { args: { mine: 'signed-out', signIn: 'open' } }

export const SignInBlocked: Story = { args: { mine: 'signed-out', signIn: 'blocked' } }

export const SignInFailed: Story = { args: { mine: 'signed-out', signIn: 'failed' } }

export const Loading: Story = { args: { mine: 'loading', account: 'Brian' } }

export const Listed: Story = { args: { mine: 'listed', account: 'Brian' } }

export const TwoServers: Story = { args: { mine: 'listed', account: 'Brian', rows: accountRows.slice(0, 2) } }

export const Empty: Story = { args: { mine: 'empty', account: 'Brian' } }

export const CloudUnreachable: Story = { args: { mine: 'cloud-unreachable', account: 'Brian' } }

// Music has no demo, so a signed-out Music visitor sees no rows at all.
export const SignedOutNoDemo: Story = { args: { mine: 'signed-out', demo: false } }

export const LongNames: Story = {
  args: {
    mine: 'listed',
    account: 'Bartholomew Featherstonehaugh-Montgomery',
    rows: [
      serverRow({ name: LONG_NAME, hostedBy: 'Bartholomew Featherstonehaugh-Montgomery', status: 'remote-access', path: 'relay', lastUser: { kind: 'local', localUserId: 'l', username: 'a.very.long.username.indeed', usedAt: 1 } }),
      serverRow({ name: '', status: 'unknown', path: undefined }),
    ],
  },
}
