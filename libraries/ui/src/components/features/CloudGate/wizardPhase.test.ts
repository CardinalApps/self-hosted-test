import { describe, it, expect } from 'vitest'

import { wizardPhase, isMounted } from './wizardPhase'
import type { WizardPhaseInput } from './wizardPhase'

const server = (instanceId: string, connectable = true) => ({
  instanceId,
  name: instanceId,
  connectable,
})

const input = (over: Partial<WizardPhaseInput> = {}): WizardPhaseInput => ({
  session: 'signed-in',
  servers: 'loaded',
  serverOptions: [server('a'), server('b')],
  connection: 'idle',
  ...over,
})

describe('wizardPhase', () => {
  /* The point of the whole resume: a returning visitor is in the app before the cloud has been
     asked anything, so none of the states the rest of this ordering waits on are settled yet. */
  it('mounts the app on a resume that already has a session, ahead of everything else', () => {
    expect(wizardPhase(input({ resume: 'app', session: 'resuming', servers: 'idle' }))).toBe('ready')
  })

  it('shows the resume screen while a remembered connection is being reopened', () => {
    expect(wizardPhase(input({ resume: 'connect', session: 'resuming', servers: 'idle' }))).toBe('resuming-connection')
  })

  // The resume was a guess; anything that went wrong on it is the gate's business again
  it('drops a resume the moment something fails', () => {
    expect(wizardPhase(input({ resume: 'app', failure: 'server-offline', selectedInstanceId: 'a' })))
      .toBe('server-offline')
    expect(wizardPhase(input({ resume: 'connect', failure: 'relay-quota', selectedInstanceId: 'a' })))
      .toBe('relay-quota')
  })

  it('waits on the silent session resume before showing anything', () => {
    expect(wizardPhase(input({ session: 'resuming', servers: 'error', failure: 'unlinked' }))).toBe('resuming')
  })

  it('shows the landing to a signed-out visitor, whatever else is stale in state', () => {
    expect(wizardPhase(input({ session: 'signed-out', failure: 'relay-quota' }))).toBe('signed-out')
  })

  it('reports the cloud IDP being unreachable', () => {
    expect(wizardPhase(input({ servers: 'error' }))).toBe('cloud-unreachable')
  })

  it('shows the loader until the server list has landed', () => {
    expect(wizardPhase(input({ servers: 'idle' }))).toBe('loading-servers')
    expect(wizardPhase(input({ servers: 'loading' }))).toBe('loading-servers')
  })

  it('lets a connection failure outrank the connecting spinner', () => {
    expect(wizardPhase(input({ selectedInstanceId: 'a', failure: 'server-offline' }))).toBe('server-offline')
    expect(wizardPhase(input({ selectedInstanceId: 'a', failure: 'relay-quota' }))).toBe('relay-quota')
    expect(wizardPhase(input({ selectedInstanceId: 'a', failure: 'relay-limit' }))).toBe('relay-limit')
    expect(wizardPhase(input({ selectedInstanceId: 'a', failure: 'unlinked' }))).toBe('unlinked')
    expect(wizardPhase(input({ selectedInstanceId: 'a', failure: 'connect-error' }))).toBe('connect-error')
  })

  it('mounts the app once the connection is up', () => {
    expect(wizardPhase(input({ selectedInstanceId: 'a', connection: 'ready' }))).toBe('ready')
  })

  it('connects once a server has been chosen', () => {
    expect(wizardPhase(input({ selectedInstanceId: 'a', connection: 'connecting' }))).toBe('connecting')
  })

  it('asks the user to choose when nothing is selected', () => {
    expect(wizardPhase(input())).toBe('picking')
  })

  it('has its own screen for an account with no claimed servers', () => {
    expect(wizardPhase(input({ serverOptions: [] }))).toBe('no-servers')
  })

  it('still shows the picker when the only servers have Remote Access off', () => {
    expect(wizardPhase(input({ serverOptions: [server('a', false)] }))).toBe('picking')
  })

  describe('a visitor on the demo, with no Cardinal account', () => {
    const visitor = (over: Partial<WizardPhaseInput> = {}) =>
      input({ session: 'signed-out', servers: 'idle', serverOptions: [], selectedInstanceId: 'cardinal-demo', demo: true, ...over })

    it('connects without a server list', () => {
      expect(wizardPhase(visitor({ connection: 'connecting' }))).toBe('connecting')
    })

    it('mounts the app once the demo is up', () => {
      expect(wizardPhase(visitor({ connection: 'ready' }))).toBe('ready')
    })

    it('reports a failure rather than the landing', () => {
      expect(wizardPhase(visitor({ failure: 'server-offline' }))).toBe('server-offline')
      expect(wizardPhase(visitor({ failure: 'connect-error' }))).toBe('connect-error')
    })

    // A click on the demo comes after the session check, so a session still resuming is no visitor yet
    it('connects while the cloud session is still being checked', () => {
      expect(wizardPhase(visitor({ session: 'resuming' }))).toBe('connecting')
    })
  })

  // A signed-in account picks the demo like any other server, so the walk is the usual one
  it('walks a signed-in account to the demo like any other server', () => {
    expect(wizardPhase(input({ selectedInstanceId: 'cardinal-demo', demo: true, servers: 'loading' }))).toBe('loading-servers')
    expect(wizardPhase(input({ selectedInstanceId: 'cardinal-demo', demo: true }))).toBe('connecting')
  })
})

describe('isMounted', () => {
  it('is true only for the ready phase', () => {
    expect(isMounted('ready')).toBe(true)
    expect(isMounted('connecting')).toBe(false)
    expect(isMounted('resuming-connection')).toBe(false)
    expect(isMounted('relay-quota')).toBe(false)
  })
})
