import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { Progress } from './Progress'

describe('Progress', () => {
  afterEach(cleanup)

  it('is a named progressbar with its value', () => {
    render(<Progress label="Watched" value={40} />)

    const bar = screen.getByRole('progressbar', { name: 'Watched' })
    expect(bar.getAttribute('aria-valuenow')).toBe('40')
    expect(bar.getAttribute('aria-valuemax')).toBe('100')
  })

  it('fills the bar to the value within its range', () => {
    const { container } = render(<Progress label="Watched" value={30} min={0} max={120} />)

    expect(container.querySelector<HTMLElement>('[data-slot="progress-indicator"]')?.style.width).toBe('25%')
  })

  it('has no value while indeterminate', () => {
    render(<Progress label="Scanning" value={null} />)

    expect(screen.getByRole('progressbar').hasAttribute('aria-valuenow')).toBe(false)
  })

  it('says its value in the words given', () => {
    render(<Progress label="Watched" value={60} valueText={(value) => `${100 - (value ?? 0)} minutes left`} />)

    expect(screen.getByRole('progressbar').getAttribute('aria-valuetext')).toBe('40 minutes left')
  })

  it('draws a ring with the arc to the value', () => {
    const { container } = render(<Progress label="Watched" value={75} shape="ring" />)

    expect(screen.getByRole('progressbar').getAttribute('data-shape')).toBe('ring')
    expect(container.querySelector('[data-slot="progress-indicator"]')?.getAttribute('stroke-dashoffset')).toBe('25')
  })

  it('keeps the ring inside its range', () => {
    const { container } = render(<Progress label="Watched" value={150} shape="ring" />)

    expect(container.querySelector('[data-slot="progress-indicator"]')?.getAttribute('stroke-dashoffset')).toBe('0')
  })
})
