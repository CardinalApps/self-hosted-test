import type { Meta, StoryObj } from '@storybook/react'

import GateScreen from './GateScreen'
import SSOLogin from '../../interaction/SSOLogin'
import RemoteAccessStatusIndicator from '../RemoteAccessStatusIndicator'

import { CardinalApp } from '../../../lib/env/cardinal'
import { store } from '../../../store'
import { remoteAccessActions } from '../../../store/slices/remoteAccess'

import type { CloudServerOption } from './servers'

/*
 * CloudGate's screens, one story each.
 *
 * The stories render GateScreen rather than CloudGate itself. CloudGate's phase is the product of a
 * cloud session, a claims fetch and a dial walk, none of which exist in Storybook — but GateScreen
 * is the whole of what CloudGate draws, taking that phase as a prop, so every screen here is the
 * one the real gate renders.
 */

// Seeds the connecting story's status badge so its hook finds an entry instead of negotiating.
store.dispatch(remoteAccessActions.connectionRequested({ instanceId: 'story-cloud-gate' }))

const SERVERS: CloudServerOption[] = [
  {
    instanceId: 'story-basement',
    name: 'Basement Server',
    lastSeen: '2026-08-24T18:04:00.000Z',
    connectable: true,
  },
  {
    instanceId: 'story-cottage',
    name: 'Cottage NAS',
    lastSeen: '2026-07-02T12:30:00.000Z',
    connectable: true,
  },
  {
    instanceId: 'story-office',
    name: 'Office Mini PC',
    lastSeen: '2026-05-11T20:15:00.000Z',
    connectable: false,
  },
]

const meta = {
  title: 'Feature/CloudLoginScreen',
  component: GateScreen,
  args: {
    app: CardinalApp.MUSIC,
    appName: 'Cardinal Music',
    lang: 'en',
    serverName: 'Basement Server',
    servers: SERVERS,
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
} satisfies Meta<typeof GateScreen>

type Story = StoryObj<typeof meta>

export default meta

/**
 * The first thing a visitor to music.cardinalapps.io sees, on LoginScreen's layout
 * over a gradient in the app icon's own colors. The button runs the real popup SSO
 * flow, registered here under the component library's app ID so it works from
 * Storybook's origin.
 */
export const Landing: Story = {
  args: {
    phase: 'signed-out',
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

// The silent session resume that runs before the landing screen is committed to.
export const Resuming: Story = {
  args: { phase: 'resuming' },
}

export const LoadingServers: Story = {
  args: { phase: 'loading-servers' },
}

/**
 * Servers the account has signed into. The third holds no Remote Access slot, so
 * it is listed and disabled with the setting to go change, rather than hidden.
 */
export const ServerPicker: Story = {
  args: { phase: 'picking' },
}

/**
 * The account's only server has Remote Access switched off. Nothing here can be
 * dialed, so there is no auto-selection and this list, with its one unusable
 * row, is as far as the gate gets.
 */
export const OnlyServerHasRemoteAccessOff: Story = {
  args: {
    phase: 'picking',
    servers: [SERVERS[2]],
    canPickAnother: false,
  },
}

export const NoServers: Story = {
  args: {
    phase: 'no-servers',
    servers: [],
  },
}

// The dial walk, with the live badge showing which route it settled on.
export const Connecting: Story = {
  args: {
    phase: 'connecting',
    statusIndicator: <RemoteAccessStatusIndicator instanceId="story-cloud-gate" />,
  },
}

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
 * which it does when no local user is linked to it.
 */
export const UnlinkedAccount: Story = {
  args: { phase: 'unlinked' },
}

export const CloudUnreachable: Story = {
  args: { phase: 'cloud-unreachable' },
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
