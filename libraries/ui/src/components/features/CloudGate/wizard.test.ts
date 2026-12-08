import { describe, it, expect } from 'vitest'

import { gateStepStates, formatServerMeta, ACTIVE_NOW_WINDOW_MS } from './wizard'
import type { WizardPhase } from './wizardPhase'
import type { CloudServerOption } from './servers'

const server = (over: Partial<CloudServerOption> = {}): CloudServerOption => ({
  instanceId: 'a',
  name: 'Basement Server',
  connectable: true,
  ...over,
})

// Local time, so the calendar-day arithmetic is tested in the zone it runs in.
const at = (year: number, month: number, day: number, hour = 12, minute = 0) =>
  new Date(year, month - 1, day, hour, minute).getTime()

const seenAt = (ms: number) => new Date(ms).toISOString()

describe('gateStepStates', () => {
  it('opens on the login step, with nothing behind it', () => {
    expect(gateStepStates('signed-out')).toEqual({ login: 'current', servers: 'upcoming', connect: 'upcoming' })
  })

  it('shows the silent session resume as the login step working', () => {
    expect(gateStepStates('resuming')).toEqual({ login: 'pending', servers: 'upcoming', connect: 'upcoming' })
    expect(gateStepStates('resuming-connection')).toEqual({ login: 'pending', servers: 'upcoming', connect: 'upcoming' })
  })

  it('shows the claims fetch as the server step working', () => {
    expect(gateStepStates('loading-servers')).toEqual({ login: 'complete', servers: 'pending', connect: 'upcoming' })
  })

  it('leaves the server step open for every state the user answers it in', () => {
    const open = { login: 'complete', servers: 'current', connect: 'upcoming' }

    expect(gateStepStates('picking')).toEqual(open)
    expect(gateStepStates('no-servers')).toEqual(open)
    expect(gateStepStates('cloud-unreachable')).toEqual(open)
  })

  it('holds the connection step open while the dial walk and the login run', () => {
    expect(gateStepStates('connecting')).toEqual({ login: 'complete', servers: 'complete', connect: 'pending' })
  })

  /* The point of the redesign: a failure lands on the step it happened on, with the steps that
     worked still on screen, rather than replacing the whole gate with an error. */
  it('returns the connection step to the user for every failure, with the earlier steps kept', () => {
    const failed = { login: 'complete', servers: 'complete', connect: 'current' }
    const failures: WizardPhase[] = ['server-offline', 'relay-quota', 'relay-limit', 'unlinked', 'connect-error']

    for (const phase of failures) {
      expect(gateStepStates(phase)).toEqual(failed)
    }
  })

  it('finishes every step once the app can be handed over to', () => {
    expect(gateStepStates('ready')).toEqual({ login: 'complete', servers: 'complete', connect: 'complete' })
  })

  it('never leaves two steps current at once', () => {
    const phases: WizardPhase[] = [
      'resuming',
      'resuming-connection',
      'signed-out',
      'loading-servers',
      'cloud-unreachable',
      'no-servers',
      'picking',
      'connecting',
      'ready',
      'server-offline',
      'relay-quota',
      'relay-limit',
      'unlinked',
      'connect-error',
    ]

    for (const phase of phases) {
      const states = Object.values(gateStepStates(phase))
      const open = states.filter((status) => status === 'current' || status === 'pending')

      expect(open.length).toBeLessThanOrEqual(1)
    }
  })
})

describe('formatServerMeta', () => {
  const now = at(2026, 8, 24)

  it('calls a server seen moments ago active', () => {
    expect(formatServerMeta(server({ lastSeen: seenAt(now - 60 * 1000) }), 'en', now)).toBe('[Active now]')
  })

  it('stops calling it active once the window has passed', () => {
    const stale = server({ lastSeen: seenAt(now - ACTIVE_NOW_WINDOW_MS - 1000) })

    expect(formatServerMeta(stale, 'en', now)).toBe('[Last seen today, Aug 24]')
  })

  it('gives the days and the date together', () => {
    expect(formatServerMeta(server({ lastSeen: seenAt(at(2026, 8, 20)) }), 'en', now)).toBe('[Last seen 4 days ago, Aug 20]')
  })

  it('counts days as a calendar does, not in whole 24 hour blocks', () => {
    const lastNight = server({ lastSeen: seenAt(at(2026, 8, 23, 23, 30)) })

    expect(formatServerMeta(lastNight, 'en', at(2026, 8, 24, 0, 30))).toBe('[Last seen yesterday, Aug 23]')
  })

  it('names today and yesterday rather than counting them', () => {
    expect(formatServerMeta(server({ lastSeen: seenAt(at(2026, 8, 24, 1)) }), 'en', now)).toBe('[Last seen today, Aug 24]')
    expect(formatServerMeta(server({ lastSeen: seenAt(at(2026, 8, 23)) }), 'en', now)).toBe('[Last seen yesterday, Aug 23]')
  })

  it('says so when the claim carries no usable timestamp', () => {
    expect(formatServerMeta(server({ lastSeen: undefined }), 'en', now)).toBe('[Not seen yet]')
    expect(formatServerMeta(server({ lastSeen: 'not-a-date' }), 'en', now)).toBe('[Not seen yet]')
  })

  /* A server with no Remote Access slot cannot be dialed at all, so how long ago it was seen is not
     the thing standing between the user and it. */
  it('says a server cannot be reached instead of giving its age', () => {
    const off = server({ connectable: false, lastSeen: seenAt(now) })

    expect(formatServerMeta(off, 'en', now)).toBe('[Not reachable]')
  })

  it('marks the demo as the demo rather than giving its age', () => {
    expect(formatServerMeta(server({ demo: true, lastSeen: seenAt(now) }), 'en', now)).toBe('[Public demo]')
  })
})
