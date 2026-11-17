import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'

import Toast from './Toast'

afterEach(cleanup)

describe('Toast', () => {
  /* Toast bodies carry copied links, server messages and other text that did not come from this
     app, and the Admin app that shows them holds the owner's tokens. */
  it('renders a body as text, never as markup', () => {
    const { container } = render(
      <Toast title="Copied" body={'<img src="x" onerror="alert(1)"><b>bold</b>'} />,
    )

    const body = container.querySelector('.toast-body')

    expect(body?.textContent).toBe('<img src="x" onerror="alert(1)"><b>bold</b>')
    expect(body?.querySelector('img')).toBeNull()
    expect(body?.querySelector('b')).toBeNull()
  })

  it('renders markup only when it is handed over as trusted', () => {
    const { container } = render(
      <Toast title="Update" trustedHtmlBody="<p><a href='https://cardinalapps.io'>Release notes</a></p>" />,
    )

    expect(container.querySelector('.toast-body a')?.getAttribute('href')).toBe('https://cardinalapps.io')
    expect(container.querySelector('.toast')?.classList.contains('has-body')).toBe(true)
  })

  it('has no body element without either', () => {
    const { container } = render(<Toast title="Saved" />)

    expect(container.querySelector('.toast-body')).toBeNull()
    expect(container.querySelector('.toast')?.classList.contains('has-body')).toBe(false)
  })
})
