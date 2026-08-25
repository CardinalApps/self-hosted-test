import { describe, it, expect } from 'vitest'

import { pinnedWidthStyle } from './Select'

describe('pinnedWidthStyle', () => {
  it('leaves an unpinned select to the layout, whatever it has measured', () => {
    expect(pinnedWidthStyle(false, null)).toBeUndefined()
    expect(pinnedWidthStyle(false, 118)).toBeUndefined()
  })

  it('holds a pinned select at the width it measured', () => {
    expect(pinnedWidthStyle(true, 118)).toEqual({ width: 118 })
  })

  it('waits for a measurement before pinning anything', () => {
    expect(pinnedWidthStyle(true, null)).toBeUndefined()
    expect(pinnedWidthStyle(true, 0)).toBeUndefined()
  })
})
