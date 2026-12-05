import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { ArtworkColor, safeColor } from './ArtworkColor'

describe('ArtworkColor', () => {
  it('hands the colour down as --artwork', () => {
    const { container } = render(<ArtworkColor color="#336699" />)

    expect((container.firstChild as HTMLElement).style.getPropertyValue('--artwork')).toBe('#336699')
  })

  it('leaves the property unset without a colour', () => {
    const { container } = render(<ArtworkColor color={null} />)

    expect((container.firstChild as HTMLElement).getAttribute('style')).toBeNull()
  })

  it('takes only a plain colour', () => {
    expect(safeColor('rgb(10, 20, 30)')).toBe('rgb(10, 20, 30)')
    expect(safeColor('red; background: url(x)')).toBeNull()
  })
})
