import { describe, it, expect } from 'vitest'

import { formatPublicUserId } from './publicUserId'

describe('formatPublicUserId', () => {
  it('groups the twelve letters into threes', () => {
    expect(formatPublicUserId('kcmrvfeahwtz')).toBe('kcmr-vfea-hwtz')
  })

  /* People pass the ID around in its display form, so it arrives hyphenated and cased however it
     was typed and still has to render identically. */
  it('reads an ID that already carries its hyphens or its casing', () => {
    expect(formatPublicUserId('KCMR-VFEA-HWTZ')).toBe('kcmr-vfea-hwtz')
    expect(formatPublicUserId('kcmr vfea hwtz')).toBe('kcmr-vfea-hwtz')
  })

  // Splitting something that is not an ID would misrepresent it, so it comes back as it went in
  it('leaves a value that is not twelve letters alone', () => {
    expect(formatPublicUserId('kcmrvfea')).toBe('kcmrvfea')
    expect(formatPublicUserId('kcmrvfeahwtzzz')).toBe('kcmrvfeahwtzzz')
  })

  it('reads a missing ID as nothing to show', () => {
    expect(formatPublicUserId('')).toBe('')
    expect(formatPublicUserId(null)).toBe('')
    expect(formatPublicUserId(undefined)).toBe('')
  })
})
