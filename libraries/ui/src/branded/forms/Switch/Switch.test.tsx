import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { Switch } from './Switch'

describe('Switch', () => {
  afterEach(cleanup)

  it('is a switch named by its label and described by its help', () => {
    render(<Switch label="Autoplay" help="Starts the next episode when one ends." />)

    const control = screen.getByRole('switch', { name: 'Autoplay' })
    expect(control.getAttribute('aria-checked')).toBe('false')
    expect(control.getAttribute('aria-describedby')).toBe(screen.getByText('Starts the next episode when one ends.').id)
  })

  it('flips when clicked', () => {
    const onCheckedChange = vi.fn()
    render(<Switch label="Autoplay" onCheckedChange={onCheckedChange} />)

    fireEvent.click(screen.getByRole('switch'))

    expect(onCheckedChange).toHaveBeenCalledWith(true)
    expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('true')
  })

  it('follows a controlled value', () => {
    const { rerender } = render(<Switch label="Autoplay" checked={false} />)
    rerender(<Switch label="Autoplay" checked />)

    expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('true')
  })

  it('does not flip while disabled', () => {
    const onCheckedChange = vi.fn()
    render(<Switch label="Autoplay" disabled onCheckedChange={onCheckedChange} />)

    fireEvent.click(screen.getByRole('switch'))

    expect(onCheckedChange).not.toHaveBeenCalled()
    expect(screen.getByRole('switch').getAttribute('aria-disabled')).toBe('true')
  })
})
