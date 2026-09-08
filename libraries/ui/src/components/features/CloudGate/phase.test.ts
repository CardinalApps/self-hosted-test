import { describe, it, expect } from 'vitest'

import { gatePhase, isMounted } from './phase'
import type { CloudGateInput } from './phase'

const server = (instanceId: string, connectable = true) => ({
  instanceId,
  name: instanceId,
  connectable,
})

const input = (over: Partial<CloudGateInput> = {}): CloudGateInput => ({
  session: 'signed-in',
  servers: 'loaded',
  serverOptions: [server('a'), server('b')],
  connection: 'idle',
  ...over,
})

describe('gatePhase', () => {
  /* The point of the whole resume: a returning visitor is in the app before the cloud has been
     asked anything, so none of the states the rest of this ordering waits on are settled yet. */
  it('mounts the app on a resume that already has a session, ahead of everything else', () => {
    expect(gatePhase(input({ resume: 'app', session: 'resuming', servers: 'idle' }))).toBe('ready')
  })

  it('shows the resume screen while a remembered connection is being reopened', () => {
    expect(gatePhase(input({ resume: 'connect', session: 'resuming', servers: 'idle' }))).toBe('resuming-connection')
  })

  // The resume was a guess; anything that went wrong on it is the gate's business again
  it('drops a resume the moment something fails', () => {
    expect(gatePhase(input({ resume: 'app', failure: 'server-offline', selectedInstanceId: 'a' })))
      .toBe('server-offline')
    expect(gatePhase(input({ resume: 'connect', failure: 'relay-quota', selectedInstanceId: 'a' })))
      .toBe('relay-quota')
  })

  it('waits on the silent session resume before showing anything', () => {
    expect(gatePhase(input({ session: 'resuming', servers: 'error', failure: 'unlinked' }))).toBe('resuming')
  })

  it('shows the landing to a signed-out visitor, whatever else is stale in state', () => {
    expect(gatePhase(input({ session: 'signed-out', failure: 'relay-quota' }))).toBe('signed-out')
  })

  it('reports the cloud IDP being unreachable', () => {
    expect(gatePhase(input({ servers: 'error' }))).toBe('cloud-unreachable')
  })

  it('shows the loader until the server list has landed', () => {
    expect(gatePhase(input({ servers: 'idle' }))).toBe('loading-servers')
    expect(gatePhase(input({ servers: 'loading' }))).toBe('loading-servers')
  })

  it('lets a connection failure outrank the connecting spinner', () => {
    expect(gatePhase(input({ selectedInstanceId: 'a', failure: 'server-offline' }))).toBe('server-offline')
    expect(gatePhase(input({ selectedInstanceId: 'a', failure: 'relay-quota' }))).toBe('relay-quota')
    expect(gatePhase(input({ selectedInstanceId: 'a', failure: 'relay-limit' }))).toBe('relay-limit')
    expect(gatePhase(input({ selectedInstanceId: 'a', failure: 'unlinked' }))).toBe('unlinked')
    expect(gatePhase(input({ selectedInstanceId: 'a', failure: 'connect-error' }))).toBe('connect-error')
  })

  it('mounts the app once the connection is up', () => {
    expect(gatePhase(input({ selectedInstanceId: 'a', connection: 'ready' }))).toBe('ready')
  })

  it('connects once a server has been chosen', () => {
    expect(gatePhase(input({ selectedInstanceId: 'a', connection: 'connecting' }))).toBe('connecting')
  })

  it('asks the user to choose when nothing is selected', () => {
    expect(gatePhase(input())).toBe('picking')
  })

  it('has its own screen for an account with no claimed servers', () => {
    expect(gatePhase(input({ serverOptions: [] }))).toBe('no-servers')
  })

  it('still shows the picker when the only servers have Remote Access off', () => {
    expect(gatePhase(input({ serverOptions: [server('a', false)] }))).toBe('picking')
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
