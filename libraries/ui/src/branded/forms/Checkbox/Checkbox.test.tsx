import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { Checkbox } from './Checkbox'

describe('Checkbox', () => {
  afterEach(cleanup)

  it('is a checkbox named by its label and described by its help', () => {
    render(<Checkbox label="Include specials" help="Specials appear as season 0." />)

    const box = screen.getByRole('checkbox', { name: 'Include specials' })
    expect(box.getAttribute('aria-checked')).toBe('false')
    expect(box.getAttribute('aria-describedby')).toBe(screen.getByText('Specials appear as season 0.').id)
  })

  it('ticks when clicked and reports only the value', () => {
    const onCheckedChange = vi.fn()
    render(<Checkbox label="Include specials" onCheckedChange={onCheckedChange} />)

    fireEvent.click(screen.getByRole('checkbox'))

    expect(onCheckedChange).toHaveBeenCalledWith(true)
    expect(screen.getByRole('checkbox').getAttribute('aria-checked')).toBe('true')
  })

  it('says when only part is chosen', () => {
    render(<Checkbox label="Select all" indeterminate />)

    expect(screen.getByRole('checkbox').getAttribute('aria-checked')).toBe('mixed')
  })

  it('does not tick while disabled', () => {
    const onCheckedChange = vi.fn()
    render(<Checkbox label="Include specials" disabled onCheckedChange={onCheckedChange} />)

    fireEvent.click(screen.getByRole('checkbox'))

    expect(onCheckedChange).not.toHaveBeenCalled()
  })
})
