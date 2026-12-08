import { describe, it, expect } from 'vitest'

import { mergeServerList, autoSelectableServer } from './servers'
import type { CloudClaim, ServerSlots } from './servers'

const claim = (over: Partial<CloudClaim>): CloudClaim => ({
  claimId: `claim-${Math.random()}`,
  appId: 'app-1',
  appNameSetByUser: 'Server',
  instanceId: 'instance-1',
  lastSeen: '2026-01-01T00:00:00.000Z',
  ...over,
})

const slots = (instanceIds: string[]): ServerSlots => ({
  used: instanceIds.length,
  limit: 3,
  instanceIds,
})

describe('mergeServerList', () => {
  it('folds several app claims on one server into a single row', () => {
    const merged = mergeServerList([
      claim({ instanceId: 'a', appId: 'music', appNameSetByUser: 'Basement' }),
      claim({ instanceId: 'a', appId: 'photos', appNameSetByUser: 'Basement' }),
    ], slots(['a']))

    expect(merged).toHaveLength(1)
    expect(merged[0]).toMatchObject({ instanceId: 'a', name: 'Basement', connectable: true })
  })

  it('takes the name and lastSeen from the most recently seen claim', () => {
    const merged = mergeServerList([
      claim({ instanceId: 'a', appNameSetByUser: 'Old name', lastSeen: '2026-01-01T00:00:00.000Z' }),
      claim({ instanceId: 'a', appNameSetByUser: 'New name', lastSeen: '2026-06-01T00:00:00.000Z' }),
    ], slots(['a']))

    expect(merged[0].name).toBe('New name')
    expect(merged[0].lastSeen).toBe('2026-06-01T00:00:00.000Z')
  })

  it('keeps claims that hold no Remote Access slot, marked unconnectable', () => {
    const merged = mergeServerList([
      claim({ instanceId: 'a', appNameSetByUser: 'Dialable' }),
      claim({ instanceId: 'b', appNameSetByUser: 'Remote Access off' }),
    ], slots(['a']))

    expect(merged.map((server) => server.instanceId)).toEqual(['a', 'b'])
    expect(merged.find((server) => server.instanceId === 'b')?.connectable).toBe(false)
  })

  it('sorts connectable servers first, then by most recently seen', () => {
    const merged = mergeServerList([
      claim({ instanceId: 'off', lastSeen: '2026-09-01T00:00:00.000Z' }),
      claim({ instanceId: 'old', lastSeen: '2026-01-01T00:00:00.000Z' }),
      claim({ instanceId: 'new', lastSeen: '2026-08-01T00:00:00.000Z' }),
    ], slots(['old', 'new']))

    expect(merged.map((server) => server.instanceId)).toEqual(['new', 'old', 'off'])
  })

  it('falls back to the instance ID when the server was never named', () => {
    const merged = mergeServerList([claim({ instanceId: 'a', appNameSetByUser: '' })], slots(['a']))

    expect(merged[0].name).toBe('a')
  })

  it('survives missing and malformed input', () => {
    expect(mergeServerList([], slots([]))).toEqual([])
    expect(mergeServerList(undefined as unknown as CloudClaim[], slots([]))).toEqual([])
    expect(mergeServerList([claim({ instanceId: undefined })], undefined as unknown as ServerSlots)).toEqual([])
  })

  it('treats an unparseable lastSeen as the oldest', () => {
    const merged = mergeServerList([
      claim({ instanceId: 'a', appNameSetByUser: 'Broken clock', lastSeen: 'not-a-date' }),
      claim({ instanceId: 'a', appNameSetByUser: 'Real clock', lastSeen: '2026-01-01T00:00:00.000Z' }),
    ], slots(['a']))

    expect(merged[0].name).toBe('Real clock')
  })
})

describe('autoSelectableServer', () => {
  it('returns the only connectable server', () => {
    const servers = mergeServerList([
      claim({ instanceId: 'a' }),
      claim({ instanceId: 'b' }),
    ], slots(['a']))

    expect(autoSelectableServer(servers)?.instanceId).toBe('a')
  })

  it('returns nothing when the user must choose', () => {
    const servers = mergeServerList([
      claim({ instanceId: 'a' }),
      claim({ instanceId: 'b' }),
    ], slots(['a', 'b']))

    expect(autoSelectableServer(servers)).toBeUndefined()
  })

  it('returns nothing when no server can be dialed', () => {
    const servers = mergeServerList([claim({ instanceId: 'a' })], slots([]))

    expect(autoSelectableServer(servers)).toBeUndefined()
  })

  // The demo is listed for everyone, so it is never the reason there is a choice to make
  it('does not count the demo as a server to choose between', () => {
    const servers = mergeServerList([claim({ instanceId: 'a' })], slots(['a']))
    const demo = { instanceId: 'cardinal-demo', name: 'Cardinal Demo', connectable: true, demo: true }

    expect(autoSelectableServer([...servers, demo])?.instanceId).toBe('a')
    expect(autoSelectableServer([demo])).toBeUndefined()
  })
})
