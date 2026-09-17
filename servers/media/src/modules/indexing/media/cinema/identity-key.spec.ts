import { describe, test, expect } from '@jest/globals'

import { episodeIdentityKey, movieIdentityKey, normalize, showIdentityKey } from './identity-key'

describe('normalize', () => {
  test('lowercases and collapses punctuation to single spaces', () => {
    expect(normalize('Blade Runner 2049')).toBe('blade runner 2049')
    expect(normalize('  Blade   Runner::2049  ')).toBe('blade runner 2049')
  })

  test('strips accents through NFKD', () => {
    expect(normalize('Amélie')).toBe(normalize('Amelie'))
    expect(normalize('Léon')).toBe('leon')
    expect(normalize('Ｂｌａｄｅ')).toBe('blade')
  })

  test('spells out ampersands', () => {
    expect(normalize('Tom & Jerry')).toBe('tom and jerry')
    expect(normalize('Tom and Jerry')).toBe('tom and jerry')
  })

  test('is empty for nothing', () => {
    expect(normalize('')).toBe('')
    expect(normalize(null)).toBe('')
    expect(normalize(undefined)).toBe('')
  })
})

describe('identity keys', () => {
  test('a movie key is the normalized title and the year', () => {
    expect(movieIdentityKey('Blade Runner 2049', 2017)).toBe('blade runner 2049|2017')
  })

  test('a movie with no year keys on an empty year, which is why it merges', () => {
    expect(movieIdentityKey('Blade Runner 2049', null)).toBe('blade runner 2049|')
    expect(movieIdentityKey('Blade Runner 2049')).toBe('blade runner 2049|')
  })

  test('the same movie written two ways resolves to one key', () => {
    expect(movieIdentityKey('Amélie', 2001)).toBe(movieIdentityKey('Amelie', 2001))
  })

  test('shows key the same way as movies', () => {
    expect(showIdentityKey('The Wire', 2002)).toBe('the wire|2002')
  })

  test('an episode key is scoped to its show', () => {
    const show = showIdentityKey('The Wire', 2002)
    expect(episodeIdentityKey(show, 1, 5)).toBe('the wire|2002|1|5')
    expect(episodeIdentityKey(show, 1, 5)).not.toBe(episodeIdentityKey(showIdentityKey('Other', 2002), 1, 5))
  })
})
