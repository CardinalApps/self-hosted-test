import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react'

import GateWizard from './GateWizard'
import SSOLogin from '../../interaction/SSOLogin'
import RemoteAccessStatusIndicator from '../RemoteAccessStatusIndicator'

import { CardinalApp } from '../../../lib/env/cardinal'
import { store } from '../../../store'
import { remoteAccessActions } from '../../../store/slices/remoteAccess'

import type { WizardPhase } from './wizardPhase'
import type { CloudServerOption } from './servers'

/*
 * CloudGate, one state per story.
 *
 * The stories render GateWizard rather than CloudGate itself. CloudGate's phase is the product of a
 * cloud session, a claims fetch and a dial walk, none of which exist in Storybook — but GateWizard
 * is the whole of what CloudGate draws, taking that phase as a prop, so every state here is the one
 * the real gate renders.
 */

// Seeds the connecting story's status badge so its hook finds an entry instead of negotiating.
store.dispatch(remoteAccessActions.connectionRequested({ instanceId: 'story-cloud-gate' }))

const daysAgo = (days: number, hour = 14) => {
  const date = new Date()
  date.setDate(date.getDate() - days)
  date.setHours(hour, 5, 0, 0)
  return date.toISOString()
}

/* Relative to whenever the story is opened, so the "last seen" notes read as they would against a
   live claims list rather than aging into nonsense. */
const SERVERS: CloudServerOption[] = [
  {
    instanceId: 'story-basement',
    name: 'Basement Server',
    lastSeen: new Date(Date.now() - 90 * 1000).toISOString(),
    connectable: true,
  },
  {
    instanceId: 'story-cottage',
    name: 'Cottage NAS',
    lastSeen: daysAgo(4),
    connectable: true,
  },
  {
    instanceId: 'story-office',
    name: 'Office Mini PC',
    lastSeen: daysAgo(96),
    connectable: false,
  },
]

const meta = {
  title: 'Feature/CloudLoginScreen',
  component: GateWizard,
  args: {
    app: CardinalApp.MUSIC,
    appName: 'Cardinal Music',
    lang: 'en',
    accountName: 'brian@cardinalapps.io',
    servers: SERVERS,
    selected: SERVERS[0],
    canPickAnother: true,
  },
  argTypes: {
    ssoButton: { control: false },
    statusIndicator: { control: false },
    iconSrc: {
      control: 'text',
      description: 'Samples this image for the background gradient instead of the app\'s own brand mark.',
    },
    palette: { control: 'object', description: 'Paints the background from these colors and skips sampling.' },
  },
} satisfies Meta<typeof GateWizard>

type Story = StoryObj<typeof meta>

export default meta

/**
 * The first thing a visitor to music.cardinalapps.io sees: three steps, the
 * first of them open. The button runs the real popup SSO flow, registered here
 * under the component library's app ID so it works from Storybook's origin.
 */
export const Landing: Story = {
  args: {
    phase: 'signed-out',
    accountName: undefined,
    selected: undefined,
    ssoButton: (
      <SSOLogin
        appId="59068b7c-2c67-4d98-aef7-44d37914b86f"
        label="Sign in with Cardinal"
        serverName="Cardinal Music"
        onSSOSuccess={() => alert('Signed in with Cardinal')}
      />
    ),
  },
}

// The silent session resume that runs before the landing is committed to.
export const Resuming: Story = {
  args: { phase: 'resuming', accountName: undefined, selected: undefined },
}

// Signed in, and the login step has collapsed to the account it signed in as. Nothing has come back
// from the claims fetch yet, so the step is working and has no list to show.
export const LoadingServers: Story = {
  args: { phase: 'loading-servers', servers: [], selected: undefined },
}

/**
 * Servers the account has signed into, with how recently each was seen. The
 * third cannot be dialed right now, which its note says and nothing else does:
 * it is an ordinary row, and Enter on it asks the cloud again. Arrow up and
 * down, then Enter.
 */
export const ServerSelection: Story = {
  args: { phase: 'picking', selected: undefined },
}

/**
 * The account's one server cannot be reached. The marker still opens on it,
 * because it is the only thing on screen to act on, and Enter asks the cloud
 * for a fresh list rather than being refused.
 */
export const TheOnlyServerIsNotReachable: Story = {
  args: {
    phase: 'picking',
    servers: [SERVERS[2]],
    selected: undefined,
    canPickAnother: false,
  },
}

/**
 * The retry, end to end. Press Enter on the row (or click it): the marker turns
 * over while the cloud is asked again, and the first answer is the same one, so
 * it settles back on the row. Ask a second time and the server comes back
 * reachable - the marker rests, the note changes, and Enter now dials it. The
 * list never leaves the screen: the step-level "Looking for your servers..."
 * line belongs to the first load, when there is no list yet.
 */
export const RetryingAnUnreachableServer: Story = {
  args: {
    phase: 'picking',
    servers: [SERVERS[2]],
    selected: undefined,
    canPickAnother: false,
  },
  render: (args) => {
    const [phase, setPhase] = useState<WizardPhase>('picking')
    const [attempts, setAttempts] = useState(0)
    const [selected, setSelected] = useState<CloudServerOption>()

    const server: CloudServerOption = { ...SERVERS[2], connectable: attempts >= 2 }

    return (
      <GateWizard
        {...args}
        phase={phase}
        servers={[server]}
        selected={selected}
        onReloadServers={() => {
          setPhase('loading-servers')
          setTimeout(() => {
            setAttempts((count) => count + 1)
            setPhase('picking')
          }, 2000)
        }}
        onSelectServer={(chosen) => {
          setSelected(chosen)
          setPhase('connecting')
          setTimeout(() => setPhase('ready'), 1400)
        }}
        onChooseAnother={() => { setSelected(undefined); setPhase('picking') }}
      />
    )
  },
}

export const NoServers: Story = {
  args: {
    phase: 'no-servers',
    servers: [],
    selected: undefined,
  },
}

// The claims fetch failed, so the step that would have listed servers says why instead.
export const CloudUnreachable: Story = {
  args: { phase: 'cloud-unreachable', selected: undefined },
}

/**
 * The dial walk, with the live badge showing which route it settled on. This is
 * the first of the connection step's two sub-phases, and naming it is the point:
 * a failure a moment later belongs to a stage the user watched go by.
 */
export const Connecting: Story = {
  args: {
    phase: 'connecting',
    connectionStage: 'dialing',
    statusIndicator: <RemoteAccessStatusIndicator instanceId="story-cloud-gate" />,
  },
}

// The second sub-phase: the connection carries traffic and the Media Server is being asked to open a session.
export const SigningIn: Story = {
  args: {
    phase: 'connecting',
    connectionStage: 'signing-in',
    statusIndicator: <RemoteAccessStatusIndicator instanceId="story-cloud-gate" />,
  },
}

/**
 * The account has exactly one dialable server, so the gate chose it. The step
 * still completes with a summary that says what happened, rather than the
 * choice appearing to have been skipped.
 */
export const AutoSelectedTheOnlyServer: Story = {
  args: {
    phase: 'connecting',
    connectionStage: 'dialing',
    servers: [SERVERS[0], SERVERS[2]],
    autoSelected: true,
    canPickAnother: false,
  },
}

/**
 * The connection never landed. The two steps that worked are still on screen,
 * and the way out is the server step, which the title reopens.
 */
export const ServerOffline: Story = {
  args: { phase: 'server-offline' },
}

// 402 from the relay: the account's metered allowance is spent.
export const RelayQuotaExhausted: Story = {
  args: { phase: 'relay-quota' },
}

// 429 from the relay: the server is holding as many relayed sessions as it can.
export const RelaySessionLimit: Story = {
  args: { phase: 'relay-limit' },
}

/**
 * The connection is fine and the Media Server refused the Cardinal account,
 * which it does when no local user is linked to it. Told apart from a server
 * that could not be reached at all, because the thing to go fix is different.
 */
export const UnlinkedAccount: Story = {
  args: { phase: 'unlinked' },
}

export const ConnectError: Story = {
  args: { phase: 'connect-error' },
}

/**
 * The same failure with only one dialable server, where there is nothing to
 * choose between and the way out is a retry.
 */
export const FailureWithNothingElseToPick: Story = {
  args: {
    phase: 'server-offline',
    servers: [SERVERS[0]],
    canPickAnother: false,
  },
}

/**
 * Every step finished. The real gate hands the app over the moment it reaches
 * this, so it is only ever on screen for a frame - but it is the record the
 * walkthrough was building the whole time.
 */
export const Connected: Story = {
  args: { phase: 'ready' },
}

/**
 * The whole failure loop, driven by the keyboard. Arrow to a server and press
 * Enter: the gate dials it and the login is refused. Then press the left arrow
 * to reach the step list, the up arrow to land on Server Selection, and Enter
 * to reopen it - the same thing the step's title does under the pointer.
 * Choosing the Basement Server succeeds.
 */
export const GoingBackFromAFailure: Story = {
  args: { phase: 'picking' },
  render: (args) => {
    const [phase, setPhase] = useState<WizardPhase>('picking')
    const [selected, setSelected] = useState<CloudServerOption>()

    return (
      <GateWizard
        {...args}
        phase={phase}
        selected={selected}
        connectionStage="signing-in"
        onSelectServer={(server) => {
          setSelected(server)
          setPhase('connecting')
          setTimeout(() => setPhase(server.instanceId === 'story-basement' ? 'ready' : 'unlinked'), 1400)
        }}
        onChooseAnother={() => { setSelected(undefined); setPhase('picking') }}
        onRetryConnection={() => { setSelected(undefined); setPhase('picking') }}
      />
    )
  },
}
