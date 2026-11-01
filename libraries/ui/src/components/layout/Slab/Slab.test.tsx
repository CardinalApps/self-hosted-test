import { createRef } from 'react'
import type { AnchorHTMLAttributes } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

import { extrude } from '../../../lib/brand/extrude'

import Slab, { SlabTitle } from '.'

const FakeRouterLink = (props: AnchorHTMLAttributes<HTMLAnchorElement>) => <a data-router-link="" {...props} />

afterEach(cleanup)

describe('Slab', () => {
  it('renders a static div with the default depth', () => {
    render(<Slab data-testid="slab">Content</Slab>)
    const slab = screen.getByTestId('slab')

    expect(slab.tagName).toBe('DIV')
    expect(slab.classList.contains('slab')).toBe(true)
    expect(slab.classList.contains('slab-interactive')).toBe(false)
    expect(slab.style.getPropertyValue('--slab-extrude')).toBe(extrude(10))
  })

  it('uses the depth for the mobile shadow unless one is given', () => {
    const { rerender } = render(<Slab data-testid="slab" depth={14} />)
    expect(screen.getByTestId('slab').style.getPropertyValue('--slab-extrude-mobile')).toBe(extrude(14))

    rerender(<Slab data-testid="slab" depth={14} mobileDepth={8} />)
    expect(screen.getByTestId('slab').style.getPropertyValue('--slab-extrude-mobile')).toBe(extrude(8))
  })

  it('becomes an interactive link when given an href', () => {
    render(<Slab href="/news">Read</Slab>)
    const link = screen.getByRole('link', { name: 'Read' })

    expect(link.getAttribute('href')).toBe('/news')
    expect(link.classList.contains('slab-interactive')).toBe(true)
  })

  it('presses into its shadow by the press amount', () => {
    render(<Slab href="/news" depth={12} press={5}>Read</Slab>)
    const link = screen.getByRole('link', { name: 'Read' })

    expect(link.style.getPropertyValue('--slab-press')).toBe('5px')
    expect(link.style.getPropertyValue('--slab-extrude-pressed')).toBe(extrude(7))
  })

  it('renders a button that does not submit forms by default', () => {
    render(<Slab as="button">Open</Slab>)
    const button = screen.getByRole('button', { name: 'Open' })

    expect(button.getAttribute('type')).toBe('button')
    expect(button.classList.contains('slab-interactive')).toBe(true)
  })

  it('renders through a router link component and passes its props along', () => {
    render(<Slab as={FakeRouterLink} href="/pricing" target="_blank">Pricing</Slab>)
    const link = screen.getByRole('link', { name: 'Pricing' })

    expect(link.hasAttribute('data-router-link')).toBe(true)
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.classList.contains('slab-interactive')).toBe(true)
  })

  it('lets interactive be switched off and on explicitly', () => {
    const { rerender } = render(<Slab data-testid="slab" href="/news" interactive={false} />)
    expect(screen.getByTestId('slab').classList.contains('slab-interactive')).toBe(false)

    rerender(<Slab data-testid="slab" as="article" interactive />)
    expect(screen.getByTestId('slab').classList.contains('slab-interactive')).toBe(true)
  })

  it('keeps the caller className and style', () => {
    render(<Slab data-testid="slab" className="card" style={{ maxWidth: 400 }} />)
    const slab = screen.getByTestId('slab')

    expect(slab.classList.contains('card')).toBe(true)
    expect(slab.style.maxWidth).toBe('400px')
  })

  it('forwards its ref to the element', () => {
    const ref = createRef<HTMLElement>()
    render(<Slab ref={ref} as="section" data-testid="slab" />)

    expect(ref.current).toBe(screen.getByTestId('slab'))
  })
})

describe('SlabTitle', () => {
  it('renders an h2 by default and another heading level on request', () => {
    const { rerender } = render(<SlabTitle>Title</SlabTitle>)
    expect(screen.getByRole('heading', { level: 2, name: 'Title' }).classList.contains('slab-title')).toBe(true)

    rerender(<SlabTitle as="h3">Title</SlabTitle>)
    expect(screen.getByRole('heading', { level: 3, name: 'Title' })).toBeTruthy()
  })
})
