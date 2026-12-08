import { describe, it, expect } from 'vitest'

import { displayedFailure, gatePhase, myServersState } from './phase'

describe('gatePhase', () => {
  it('mounts the app on a resume that already has a session', () => {
    expect(gatePhase({ connection: 'idle', resume: 'app' })).toBe('ready')
  })

  it('holds the screen while a remembered connection is being reopened', () => {
    expect(gatePhase({ connection: 'connecting', resume: 'connect' })).toBe('resuming-connection')
  })

  // The resume was a guess; anything that went wrong on it puts the list back on screen
  it('drops a resume the moment something fails', () => {
    expect(gatePhase({ connection: 'idle', resume: 'app', failure: 'server-offline' })).toBe('choosing')
    expect(gatePhase({ connection: 'connecting', resume: 'connect', failure: 'unlinked' })).toBe('choosing')
  })

  it('mounts the app once the connection is up', () => {
    expect(gatePhase({ connection: 'ready' })).toBe('ready')
  })

  // Connecting, and failing to, are states of a row on the list rather than screens of their own
  it('keeps the list on screen while connecting and after a failure', () => {
    expect(gatePhase({ connection: 'idle' })).toBe('choosing')
    expect(gatePhase({ connection: 'connecting' })).toBe('choosing')
    expect(gatePhase({ connection: 'connecting', failure: 'relay-quota' })).toBe('choosing')
  })
})

describe('myServersState', () => {
  it('waits on the silent session resume', () => {
    expect(myServersState('resuming', 'error', 3)).toBe('bootstrapping')
  })

  it('is signed out whatever is stale in the list', () => {
    expect(myServersState('signed-out', 'loaded', 3)).toBe('signed-out')
  })

  it('loads until the list has landed', () => {
    expect(myServersState('signed-in', 'idle', 0)).toBe('loading')
    expect(myServersState('signed-in', 'loading', 0)).toBe('loading')
  })

  it('reports the cloud being unreachable', () => {
    expect(myServersState('signed-in', 'error', 0)).toBe('cloud-unreachable')
  })

  it('tells an empty account from a listed one', () => {
    expect(myServersState('signed-in', 'loaded', 0)).toBe('empty')
    expect(myServersState('signed-in', 'loaded', 2)).toBe('listed')
  })
})

describe('displayedFailure', () => {
  // The offline copy points at the Remote Access guide, which has nothing to say about Cardinal's own server
  it('reads the demo being offline as the general failure', () => {
    expect(displayedFailure('server-offline', true)).toBe('connect-error')
    expect(displayedFailure('server-offline', false)).toBe('server-offline')
    expect(displayedFailure('relay-quota', true)).toBe('relay-quota')
  })
})
