import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { ArtworkColor, ArtworkWash, safeColor, washTint } from './ArtworkColor'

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

  it('washes in the most colourful of the artwork\'s colours, at a steady strength', () => {
    const tint = washTint(['#678b94', '#7d4750', '#3b534f'])
    const [r, g, b] = [1, 3, 5].map((at) => parseInt(tint!.slice(at, at + 2), 16))

    expect(r).toBeGreaterThan(g)
    expect(r).toBeGreaterThan(b)
    expect(washTint('#00c7c8')).toMatch(/^#[0-9a-f]{6}$/)
  })

  it('gives a black-and-white cover, or none, no wash', () => {
    expect(washTint(['#848b88', '#e2dfcb', '#f2ecd4'])).toBeNull()
    expect(washTint([])).toBeNull()
    expect(washTint(undefined)).toBeNull()
    expect(render(<ArtworkWash color="#808080" />).container.firstChild).toBeNull()
  })
})
