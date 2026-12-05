import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { themeStylesheet } from './customTheme'

const DEFAULT_FONT = "'Heebo', 'Helvetica', 'Arial', sans-serif"

describe('themeStylesheet', () => {
  // jsdom has no CSS.supports: a colour here is anything shaped like hex or rgb().
  beforeEach(() => {
    vi.stubGlobal('CSS', { supports: (_property: string, value: string) => /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%/]+\))$/i.test(value) })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('draws each legacy variable with a brand role as that role', () => {
    const sheet = themeStylesheet({ '--bg-2': '#101820', '--text-color-1': '#fafafa', '--danger': '#ff0000' }, DEFAULT_FONT)

    expect(sheet).toContain('--cb-color-ground: #101820;')
    expect(sheet).toContain('--cb-color-text: #fafafa;')
    expect(sheet).toContain('--cb-color-status-bad: #ff0000;')
    expect(sheet).toContain(':root[data-custom-theme][data-mode] [data-theme]:not([data-theme-probe])')
  })

  it('leaves out what the brand has no place for, and anything that is not a value of its kind', () => {
    const sheet = themeStylesheet({ '--gutter': '24px', '--border-radius': '8px', '--button-bg': '#000000', '--bg-1': 'red; } body { display: none' }, DEFAULT_FONT)

    expect(sheet).toBe('')
  })

  it('takes a font for the text face, but not the legacy default', () => {
    expect(themeStylesheet({ '--font-family': "'Georgia', 'Times New Roman', serif" }, DEFAULT_FONT)).toContain("--cb-type-body-font-family: 'Georgia', 'Times New Roman', serif;")
    expect(themeStylesheet({ '--font-family': DEFAULT_FONT }, DEFAULT_FONT)).toBe('')
  })

  it('puts the glass tint and blur and the scrollbar on the root', () => {
    const sheet = themeStylesheet({ '--glass-bg': '#ffffff80', '--glass-blur': '12px', '--scrollbar-color': '#333333' }, DEFAULT_FONT)

    expect(sheet).toBe(':root[data-custom-theme] { --user-glass-tint: #ffffff80; --user-glass-blur: 12px; scrollbar-color: #333333 transparent; }')
  })
})
