import { describe, it, expect } from 'vitest'

import { seatsAreFull } from './licensing'

describe('seatsAreFull', () => {
  it('reads a server with every seat taken as full', () => {
    expect(seatsAreFull({ total: 5, used: 5 })).toBe(true)
    expect(seatsAreFull({ total: 5, used: 6 })).toBe(true)
  })

  // A server with no subscription has no seats at all, so nobody can join it
  it('reads a server with no seats as full', () => {
    expect(seatsAreFull({ total: 0, used: 0 })).toBe(true)
  })

  it('reads a free seat as not full', () => {
    expect(seatsAreFull({ total: 5, used: 4 })).toBe(false)
  })

  // A warning built on a count that never arrived would be a guess
  it('does not read unknown counts as full', () => {
    expect(seatsAreFull(undefined)).toBe(false)
    expect(seatsAreFull(null)).toBe(false)
    expect(seatsAreFull({ total: undefined, used: 3 } as never)).toBe(false)
  })
})
