import { describe, expect, it } from 'vitest'

import { libraryScope } from './scope'

describe('libraryScope', () => {
  it('asks for every library when none is chosen, known or not', () => {
    expect(libraryScope([], undefined)).toEqual([])
    expect(libraryScope([], ['a'])).toEqual([])
  })

  it('waits for the server list before sending a choice', () => {
    expect(libraryScope(['a'], undefined)).toBeUndefined()
  })

  it('keeps the chosen libraries the server still has', () => {
    expect(libraryScope(['a', 'b'], ['a', 'b', 'c'])).toEqual(['a', 'b'])
    expect(libraryScope(['a', 'gone'], ['a', 'b'])).toEqual(['a'])
  })

  it('falls back to all when every chosen library is gone', () => {
    expect(libraryScope(['gone'], ['a', 'b'])).toEqual([])
    expect(libraryScope(['gone'], [])).toEqual([])
  })

  it('drops the scope when the server could not list its libraries', () => {
    expect(libraryScope(['a'], null)).toEqual([])
  })
})
