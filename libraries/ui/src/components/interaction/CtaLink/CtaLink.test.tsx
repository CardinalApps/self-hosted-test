import type { AnchorHTMLAttributes } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

import CtaLink from '.'

const FakeRouterLink = (props: AnchorHTMLAttributes<HTMLAnchorElement>) => <a data-router-link="" {...props} />

afterEach(cleanup)

describe('CtaLink', () => {
  it('renders a link with a decorative arrow after the label', () => {
    render(<CtaLink href="/pricing">See pricing</CtaLink>)
    const link = screen.getByRole('link', { name: 'See pricing' })
    const arrow = link.querySelector('i')

    expect(link.classList.contains('cta-link')).toBe(true)
    expect(link.getAttribute('href')).toBe('/pricing')
    expect(arrow?.className).toBe('fas fa-arrow-right')
    expect(arrow?.getAttribute('aria-hidden')).toBe('true')
    expect(link.lastElementChild).toBe(arrow)
  })

  it('can drop the arrow', () => {
    render(<CtaLink href="/pricing" arrow={false}>See pricing</CtaLink>)

    expect(screen.getByRole('link').querySelector('i')).toBeNull()
  })

  it('renders a button when there is no href', () => {
    const onClick = vi.fn()
    render(<CtaLink onClick={onClick}>Reveal</CtaLink>)
    const button = screen.getByRole('button', { name: 'Reveal' })
    fireEvent.click(button)

    expect(button.getAttribute('type')).toBe('button')
    expect(onClick).toHaveBeenCalledOnce()
  })

  it('renders as a plain label inside a card that is already a link', () => {
    const { container } = render(<CtaLink as="span" className="extra">Read</CtaLink>)
    const label = container.firstElementChild as HTMLElement

    expect(label.tagName).toBe('SPAN')
    expect(label.classList.contains('cta-link')).toBe(true)
    expect(label.classList.contains('extra')).toBe(true)
  })

  it('renders through a router link component', () => {
    render(<CtaLink as={FakeRouterLink} href="/news">News</CtaLink>)

    expect(screen.getByRole('link', { name: 'News' }).hasAttribute('data-router-link')).toBe(true)
  })
})
