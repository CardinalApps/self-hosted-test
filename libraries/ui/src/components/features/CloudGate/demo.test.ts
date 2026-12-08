import { describe, it, expect } from 'vitest'

import { DEMO_MEDIA_SERVER } from '@cardinalapps/topology/src/media-server/demo'

import { CardinalApp } from '../../../lib/env/cardinal'
import { DEMO_INSTANCE_ID, demoConnection, demoServerOption, withDemo } from './demo'

const own = [{ instanceId: 'a', name: 'Basement', connectable: true }]

describe('withDemo', () => {
  it('lists the demo after the account\'s own servers in the apps it serves', () => {
    expect(withDemo(own, CardinalApp.CINEMA, 'en')).toEqual([...own, demoServerOption('en')])
    expect(withDemo(own, CardinalApp.PHOTOS, 'en')).toEqual([...own, demoServerOption('en')])
    expect(withDemo([], CardinalApp.PHOTOS, 'en')).toEqual([demoServerOption('en')])
  })

  it('leaves the list alone in an app the demo has nothing for', () => {
    expect(withDemo(own, CardinalApp.MUSIC, 'en')).toBe(own)
  })
})

describe('demoServerOption', () => {
  it('is a dialable server marked as the demo', () => {
    expect(demoServerOption('en')).toEqual({ instanceId: DEMO_INSTANCE_ID, name: 'Cardinal Demo', connectable: true, demo: true })
  })
})

describe('demoConnection', () => {
  it('is a direct connection to the demo origin', () => {
    expect(demoConnection('Cardinal Demo')).toEqual({
      instanceId: DEMO_INSTANCE_ID,
      name: 'Cardinal Demo',
      origin: DEMO_MEDIA_SERVER.origin,
      kind: 'direct',
      demo: true,
    })
  })
})
