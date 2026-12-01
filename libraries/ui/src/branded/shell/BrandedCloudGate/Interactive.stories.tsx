import { useEffect, useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react'
import cinemaIcon from '@cardinalapps/branding/logos/cinema/icon.svg'
import { Button } from '@cardinalapps/branding/button'
import { Card } from '@cardinalapps/branding/card'
import { Text } from '@cardinalapps/branding/text'

import { GateFrame } from '../GateFrame'
import { CloudAccount, ServerList } from '../ServerList'
import type { CardinalSignInState } from '../ServerList'
import { accountRows, demoRow } from '../ServerList/fixtures'
import { WhosWatchingSheet } from '../WhosWatching'
import { LoginScreen } from '../LoginScreen'
import type { SignedInUser } from '../LoginScreen'
import type { MyServersState, GateFailure } from '../../../components/features/CloudGate/phase'
import type { ServerRow } from '../../../components/features/CloudGate/serverList'
import type { WhosWatchingCandidate } from '../../../components/features/CloudGate/whosWatching'
import type { LoginFormError } from '../../../components/features/AppBase/useLoginForm'
import userMenuStrings from '../../../components/interaction/UserMenu/i18n'
import { useStrings } from '../../../hooks/useStrings'

/*
  Both login flows end to end, over the pure views with every transition stubbed on a timer: nothing
  here talks to Cardinal or a Media Server. A username and password are refused when the password is
  "wrong", and accepted otherwise.
*/

const app = { name: 'Cardinal Cinema', icon: cinemaIcon }
const after = (ms: number, then: () => void) => window.setTimeout(then, ms)

// What the stories show once signed in, in place of the app.
const Watching = ({ who, server, onSwitchServer, onWhosWatching }: { who: string, server: string, onSwitchServer?: () => void, onWhosWatching: () => void }) => {
  const t = useStrings(userMenuStrings)

  return (
    <GateFrame app={app}>
      <Card className="gap-s">
        <Text step="title" level={1} className="m-0 text-text">{who}</Text>
        <p className="m-0 type-body text-text-soft">{server}</p>
        <div className="flex flex-wrap gap-xs">
          <Button intent="secondary" onClick={onWhosWatching}>{t('user-menu.whos-watching')}</Button>
          {onSwitchServer && <Button intent="secondary" onClick={onSwitchServer}>{t('user-menu.switch-server')}</Button>}
        </div>
      </Card>
    </GateFrame>
  )
}

const candidatesFor = (signedIn: boolean): WhosWatchingCandidate[] => [
  ...(signedIn ? [{ kind: 'cardinal', name: 'Brian', last: false } as const] : []),
  { kind: 'local', localUserId: 'local-2', username: 'dana', name: 'Dana', last: false },
  { kind: 'guest', localUserId: 'local-guest', last: false },
  { kind: 'sign-in' },
]

const CloudFlow = () => {
  const [mine, setMine] = useState<MyServersState>('bootstrapping')
  const [signIn, setSignIn] = useState<CardinalSignInState>('idle')
  const [rows, setRows] = useState<ServerRow[]>(accountRows.map((row) => ({ ...row, current: false })))
  const [demo, setDemo] = useState<ServerRow>(demoRow())
  const [panelFor, setPanelFor] = useState<ServerRow>()
  const [signingInAs, setSigningInAs] = useState<WhosWatchingCandidate>()
  const [failure, setFailure] = useState<GateFailure>()
  const [watching, setWatching] = useState<{ who: string, server: string, instanceId: string }>()

  useEffect(() => { const id = after(900, () => setMine('signed-out')); return () => window.clearTimeout(id) }, [])

  const update = (instanceId: string, change: Partial<ServerRow>) => {
    if (instanceId === demo.instanceId) setDemo((row) => ({ ...row, ...change }))
    else setRows((current) => current.map((row) => (row.instanceId === instanceId ? { ...row, ...change } : row)))
  }

  const connect = (row: ServerRow, who: string, refuse = false) => {
    update(row.instanceId, { connection: 'dialing', failure: undefined })
    after(900, () => update(row.instanceId, { connection: 'signing-in' }))
    after(1800, () => {
      if (refuse) {
        update(row.instanceId, { connection: 'failed', failure: 'sign-in-refused' })
        setFailure('sign-in-refused')
        setSigningInAs(undefined)
        return
      }
      setPanelFor(undefined)
      setSigningInAs(undefined)
      setRows((current) => current.map((each) => ({ ...each, current: each.instanceId === row.instanceId, connection: 'idle' })))
      setDemo((each) => ({ ...each, current: each.instanceId === row.instanceId, connection: 'idle' }))
      setWatching({ who, server: row.name, instanceId: row.instanceId })
    })
  }

  if (watching) {
    const row = [...rows, demo].find((each) => each.instanceId === watching.instanceId)!
    return (
      <Watching
        who={watching.who}
        server={watching.server}
        onSwitchServer={() => setWatching(undefined)}
        onWhosWatching={() => { setWatching(undefined); if (!row.demo) setPanelFor(row) }}
      />
    )
  }

  return (
    <GateFrame app={app} aside={<CloudAccount name={mine === 'signed-out' || mine === 'bootstrapping' ? undefined : 'Brian'} />}>
      <ServerList
        sections={{ mine: { state: mine, rows: mine === 'listed' ? rows : [] }, public: { rows: [demo] } }}
        signIn={{
          state: signIn,
          onSignIn: () => {
            setSignIn('open')
            after(1200, () => { setSignIn('idle'); setMine('loading') })
            after(2200, () => setMine('listed'))
          },
        }}
        onChoose={(row) => {
          if (row.demo) connect(row, 'everyone')
          else if (row.status === 'offline') update(row.instanceId, { connection: 'failed', failure: 'server-offline' })
          else if (row.lastUser?.kind === 'cardinal') connect(row, row.lastUser.name ?? 'Brian')
          else { setFailure(undefined); setPanelFor(row) }
        }}
        onSwitchUser={(row) => { setFailure(undefined); setPanelFor(row) }}
        canSwitchUser={(row) => !row.demo && row.connectable}
        onRetryServers={() => setMine('loading')}
      />
      {panelFor && (
        <WhosWatchingSheet
          open
          onClose={() => setPanelFor(undefined)}
          serverName={panelFor.name}
          candidates={candidatesFor(mine === 'listed')}
          publicUsers="known"
          signingInAs={signingInAs}
          failure={failure}
          onSignIn={(candidate, credentials) => {
            setFailure(undefined)
            setSigningInAs(candidate)
            const who = candidate.kind === 'cardinal' ? 'Brian' : candidate.kind === 'guest' ? 'Guest' : credentials?.username ?? ''
            connect(panelFor, who, credentials?.password === 'wrong')
          }}
        />
      )}
    </GateFrame>
  )
}

const SelfHostedFlow = () => {
  const [usersState, setUsersState] = useState<'loading' | 'loaded'>('loading')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<LoginFormError>()
  const [signIn, setSignIn] = useState<CardinalSignInState>('idle')
  const [user, setUser] = useState<SignedInUser>()
  const [watching, setWatching] = useState(false)

  useEffect(() => { const id = after(800, () => setUsersState('loaded')); return () => window.clearTimeout(id) }, [])

  const signInAs = (next: SignedInUser, refuse = false) => {
    setPending(true)
    setError(undefined)
    after(900, () => {
      setPending(false)
      if (refuse) {
        setError({ kind: 'refused', status: 401 })
        return
      }
      setUser(next)
      setWatching(true)
    })
  }

  if (watching && user) {
    return <Watching who={user.name} server="Basement" onWhosWatching={() => setWatching(false)} />
  }

  return (
    <LoginScreen
      app={app}
      serverName="Basement"
      ownerName="Brian"
      usersState={usersState}
      guestAvailable
      localAccountsAllowed
      currentUser={user}
      pending={pending}
      error={error}
      needsFirstTimeSetup={false}
      adminUrl="/admin"
      cardinal={{
        state: signIn,
        onSignIn: () => {
          setSignIn('open')
          after(1200, () => { setSignIn('idle'); signInAs({ name: 'Brian', kind: 'cardinal' }) })
        },
      }}
      onGuest={() => signInAs({ name: 'guest', kind: 'guest' })}
      onPassword={({ username, password }) => { signInAs({ name: username }, password === 'wrong'); return null }}
      onContinue={() => setWatching(true)}
      onLogOut={() => setUser(undefined)}
      onReload={() => setUsersState('loading')}
    />
  )
}

const meta = {
  title: 'Branded/Shell/Login/Interactive',
  parameters: { layout: 'fullscreen' },
} satisfies Meta

export default meta

export const Cloud: StoryObj = { render: () => <CloudFlow /> }

export const SelfHosted: StoryObj = { render: () => <SelfHostedFlow /> }
