import { describe, it, expect } from 'vitest'

import { escapeHtml } from './text'

describe('escapeHtml', () => {
  it('neutralises everything that can open a tag or an attribute', () => {
    expect(escapeHtml(`<img src="x" onerror='alert(1)'>&`))
      .toBe('&lt;img src=&quot;x&quot; onerror=&#39;alert(1)&#39;&gt;&amp;')
  })

  it('reads anything that is not a string as text', () => {
    expect(escapeHtml(undefined)).toBe('')
    expect(escapeHtml(null)).toBe('')
    expect(escapeHtml(503)).toBe('503')
  })
})
