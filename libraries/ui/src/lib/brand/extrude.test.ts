import { describe, expect, it } from 'vitest'

import { extrude } from './extrude'

describe('extrude', () => {
  it('stacks one hard shadow layer per pixel of depth', () => {
    expect(extrude(3)).toBe(
      '1px 1px 0 var(--solid-depth-color), 2px 2px 0 var(--solid-depth-color), 3px 3px 0 var(--solid-depth-color)',
    )
  })

  it('reads the depth colour from the variable, so a parent can recolour it', () => {
    expect(extrude(10).split(', ').every((layer) => layer.endsWith('var(--solid-depth-color)'))).toBe(true)
  })

  it('flattens to no shadow at zero or below', () => {
    expect(extrude(0)).toBe('none')
    expect(extrude(-4)).toBe('none')
  })

  it('rounds fractional depths to whole pixels', () => {
    expect(extrude(2.6).split(', ')).toHaveLength(3)
  })
})
