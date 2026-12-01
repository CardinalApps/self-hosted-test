import type { Meta, StoryObj } from '@storybook/react'
import cinemaIcon from '@cardinalapps/branding/logos/cinema/icon.svg'

import { GateFrame } from '../GateFrame'
import { CloudAccount, ServerList } from '../ServerList'
import { sections } from '../ServerList/fixtures'
import { WhosWatchingSheet } from './WhosWatchingSheet'
import type { WhosWatchingSheetProps } from './WhosWatchingSheet'
import type { WhosWatchingCandidate } from '../../../components/features/CloudGate/whosWatching'

const noop = () => {}

const everyone: WhosWatchingCandidate[] = [
  { kind: 'cardinal', name: 'Brian', last: true },
  { kind: 'local', localUserId: 'local-2', username: 'dana', name: 'Dana', last: false },
  { kind: 'local', localUserId: 'local-3', username: 'kids', last: false },
  { kind: 'guest', localUserId: 'local-guest', last: false },
  { kind: 'sign-in' },
]

type Args = Partial<WhosWatchingSheetProps>

// The sheet over the list it was opened from, as a person sees it.
const Over = (args: Args) => (
  <>
    <GateFrame app={{ name: 'Cardinal Cinema', icon: cinemaIcon }} aside={<CloudAccount name="Brian" />}>
      <ServerList
        sections={sections('listed')}
        signIn={{ state: 'idle', onSignIn: noop }}
        onChoose={noop}
        onSwitchUser={noop}
        canSwitchUser={(row) => !row.demo}
        onRetryServers={noop}
      />
    </GateFrame>
    <WhosWatchingSheet
      open
      onClose={noop}
      serverName="Basement"
      candidates={everyone}
      publicUsers="known"
      onSignIn={noop}
      {...args}
    />
  </>
)

const meta = {
  title: "Branded/Shell/Login/Who's watching",
  component: Over,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof Over>

export default meta

type Story = StoryObj<typeof meta>

export const Everyone: Story = {}

export const SigningIn: Story = { args: { signingInAs: everyone[0] } }

export const CheckingForGuest: Story = {
  args: { publicUsers: 'checking', candidates: everyone.filter((candidate) => candidate.kind !== 'guest') },
}

// The server has Guest turned off, or did not say.
export const NoGuest: Story = {
  args: { publicUsers: 'unknown', candidates: everyone.filter((candidate) => candidate.kind !== 'guest') },
}

// Signed out of Cardinal, with nobody remembered on this server.
export const Nobody: Story = {
  args: { candidates: [{ kind: 'guest', localUserId: 'local-guest', last: false }, { kind: 'sign-in' }] },
}

export const Unlinked: Story = { args: { failure: 'unlinked' } }

export const ServerOffline: Story = { args: { failure: 'server-offline' } }

export const LongNames: Story = {
  args: {
    serverName: 'The media server in the basement closet under the stairs, beside the boiler',
    candidates: [
      { kind: 'cardinal', name: 'Bartholomew Featherstonehaugh-Montgomery', last: false },
      { kind: 'local', localUserId: 'l', username: 'a.very.long.username.that.goes.on', last: true },
      { kind: 'sign-in' },
    ],
  },
}

// The sheet is drawn in the page's body, so its form is opened from there.
const openForm = (testId: string) => async () => {
  document.querySelector<HTMLElement>(`[data-testid="${testId}"]`)?.click()
}

export const UsernameAndPassword: Story = { play: openForm('whos-watching-sign-in') }

export const RememberedAccount: Story = { play: openForm('whos-watching-local') }

export const Refused: Story = { args: { failure: 'sign-in-refused' }, play: openForm('whos-watching-local') }
