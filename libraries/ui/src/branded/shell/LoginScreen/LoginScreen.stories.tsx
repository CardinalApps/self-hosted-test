import type { Meta, StoryObj } from '@storybook/react'
import cinemaIcon from '@cardinalapps/branding/logos/cinema/icon.svg'

import { LoginScreen } from './LoginScreen'
import type { LoginScreenProps } from './LoginScreen'

const noop = () => {}

const Screen = (args: Partial<LoginScreenProps>) => (
  <LoginScreen
    app={{ name: 'Cardinal Cinema', icon: cinemaIcon }}
    serverName="Basement"
    usersState="loaded"
    guestAvailable
    localAccountsAllowed
    pending={false}
    needsFirstTimeSetup={false}
    adminUrl="/admin"
    cardinal={{ state: 'idle', onSignIn: noop }}
    onGuest={noop}
    onPassword={() => null}
    onContinue={noop}
    onLogOut={noop}
    onReload={noop}
    {...args}
  />
)

const meta = {
  title: 'Branded/Shell/Login/Self-hosted',
  component: Screen,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof Screen>

export default meta

type Story = StoryObj<typeof meta>

export const FirstSignIn: Story = { args: { ownerName: 'Brian' } }

export const UsersLoading: Story = { args: { usersState: 'loading', guestAvailable: false } }

export const UsersError: Story = { args: { usersState: 'error', guestAvailable: false } }

export const NoGuest: Story = { args: { guestAvailable: false } }

export const LocalAccountsNotAllowed: Story = { args: { localAccountsAllowed: false } }

export const SignedIn: Story = { args: { currentUser: { name: 'Brian', kind: 'cardinal' }, ownerName: 'Brian' } }

export const SignedInAsGuest: Story = { args: { currentUser: { name: 'guest', kind: 'guest' } } }

export const NeedsSetup: Story = { args: { needsFirstTimeSetup: true } }

export const SignInOpen: Story = { args: { cardinal: { state: 'open', onSignIn: noop } } }

export const SignInBlocked: Story = { args: { cardinal: { state: 'blocked', onSignIn: noop } } }

export const SignInFailed: Story = { args: { cardinal: { state: 'failed', onSignIn: noop } } }

export const GuestUnavailable: Story = { args: { guestAvailable: false, error: { kind: 'guest-unavailable' } } }

export const Refused: Story = { args: { error: { kind: 'refused', status: 401 } } }

export const SigningIn: Story = { args: { pending: true } }

export const UsernameAndPassword: Story = {
  play: async ({ canvasElement }) => {
    canvasElement.querySelector<HTMLElement>('[data-testid="login-with-local-account-button"]')?.click()
  },
}

export const UnnamedServer: Story = { args: { serverName: undefined } }

export const LongNames: Story = {
  args: {
    serverName: 'The media server in the basement closet under the stairs, beside the boiler',
    ownerName: 'Bartholomew Featherstonehaugh-Montgomery',
    currentUser: { name: 'Bartholomew Featherstonehaugh-Montgomery', kind: 'cardinal' },
  },
}
