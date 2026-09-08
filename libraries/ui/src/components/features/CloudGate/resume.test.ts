import { describe, it, expect } from 'vitest'

import { planResume, probeAnswersFor } from './resume'
import type { LastConnection } from './memory'

const remembered: LastConnection = {
  instanceId: 'inst-1',
  name: 'Basement',
  origin: 'https://basement.test',
  kind: 'direct',
}

const checks = (over: Partial<Parameters<typeof planResume>[1]> = {}) => ({
  cloudTokenPresent: true,
  sessionLivesOn: (instanceId: string) => instanceId === 'inst-1',
  ...over,
})

describe('planResume', () => {
  it('hands the app straight over when the remembered server still has a live session', () => {
    expect(planResume(remembered, checks())).toEqual({ ...remembered, mode: 'app' })
  })

  /* Nothing to render against yet, but the origin is still the one worth dialing, which is the
     whole server list and dial walk skipped. */
  it('goes straight to the remembered origin when the session has to be opened again', () => {
    expect(planResume(remembered, checks({ sessionLivesOn: () => false })))
      .toEqual({ ...remembered, mode: 'connect' })
  })

  it('has nothing to resume with no memory of a connection', () => {
    expect(planResume(null, checks())).toBeUndefined()
  })

  /* Every request to a cloud-linked account's server carries the cloud token, and a sign-out is
     exactly the case that must land on the landing screen rather than in the app. */
  it('refuses to resume without a cloud token, however live the rest looks', () => {
    expect(planResume(remembered, checks({ cloudTokenPresent: false }))).toBeUndefined()
  })
})

describe('probeAnswersFor', () => {
  it('accepts the server it was expecting', () => {
    expect(probeAnswersFor('inst-1', { instanceId: 'inst-1' })).toBe(true)
  })

  // A remembered LAN address outlives the lease that gave it to that server
  it('rejects a different server answering on the same origin', () => {
    expect(probeAnswersFor('inst-1', { instanceId: 'inst-2' })).toBe(false)
  })

  it('accepts a server that does not say who it is', () => {
    expect(probeAnswersFor('inst-1', {})).toBe(true)
    expect(probeAnswersFor('inst-1', undefined)).toBe(true)
  })
})
