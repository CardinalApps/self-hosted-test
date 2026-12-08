import fs from 'node:fs'
import { createRequire } from 'node:module'

import { render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { BRANDS } from '@cardinalapps/products/src/brands'

import { BrandProvider } from './BrandProvider'

const [first, second] = BRANDS

describe('BrandProvider', () => {
  afterEach(() => {
    document.documentElement.removeAttribute('data-theme')
  })

  it('writes its brand to <html data-theme>', () => {
    render(<BrandProvider brand={first}><p>child</p></BrandProvider>)

    expect(document.documentElement.getAttribute('data-theme')).toBe(first)
  })

  it('follows a change of brand', () => {
    const { rerender } = render(<BrandProvider brand={first} />)
    rerender(<BrandProvider brand={second} />)

    expect(document.documentElement.getAttribute('data-theme')).toBe(second)
  })

  it('puts back what was there when it unmounts', () => {
    document.documentElement.setAttribute('data-theme', second)
    const { unmount } = render(<BrandProvider brand={first} />)
    unmount()

    expect(document.documentElement.getAttribute('data-theme')).toBe(second)
  })

  it('leaves no attribute behind when there was none', () => {
    const { unmount } = render(<BrandProvider brand={first} />)
    unmount()

    expect(document.documentElement.hasAttribute('data-theme')).toBe(false)
  })

  it('wears only brands the vendored tokens define', () => {
    const tokens = fs.readFileSync(createRequire(import.meta.url).resolve('@cardinalapps/branding/tokens.css'), 'utf8')

    expect(BRANDS.filter((brand) => !tokens.includes(`[data-theme="${brand}"]`))).toEqual([])
  })
})
