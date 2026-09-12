import { describe, it, expect, beforeEach, vi } from 'vitest'

import { setMediaServerHost } from '../../../env.cloud'
import { CardinalApp } from '../env/cardinal'

import { getOtherAppUrl } from './otherAppUrl'

// The Cardinal-hosted build swaps env.ts for env.cloud.ts through a bundler alias; this is that alias.
vi.mock('../../../env', () => import('../../../env.cloud'))

describe('getOtherAppUrl', () => {
  beforeEach(() => {
    setMediaServerHost(null)
  })

  /* The regression this test exists for: the other apps are served by the Media Server, which is
     not the origin of a page Cardinal hosts. */
  it('builds an absolute URL on the connected server', () => {
    setMediaServerHost('https://media.example.com', 'direct')

    expect(getOtherAppUrl(CardinalApp.ADMIN, '/indexing')).toBe('https://media.example.com/admin/indexing')
  })

  // The relay admits nothing without the cloud token, which a top-level navigation cannot carry
  it('has no URL to offer over a relayed connection', () => {
    setMediaServerHost('https://relay.cardinalapps.host/relay/abc', 'relay')

    expect(getOtherAppUrl(CardinalApp.ADMIN, '/indexing')).toBe(null)
  })

  it('has no URL to offer before a connection is made', () => {
    expect(getOtherAppUrl(CardinalApp.ADMIN, '/indexing')).toBe(null)
  })
})
