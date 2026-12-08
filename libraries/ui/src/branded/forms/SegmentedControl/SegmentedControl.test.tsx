import { FilmSlateIcon } from '@cardinalapps/branding/icon'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { SegmentedControl } from './SegmentedControl'

const OPTIONS = [
  { value: 'grid', label: 'Grid' },
  { value: 'list', label: 'List' },
]

describe('SegmentedControl', () => {
  afterEach(cleanup)

  it('is a named group with its chosen segment pressed', () => {
    render(<SegmentedControl label="View" options={OPTIONS} defaultValue="grid" />)

    expect(screen.getByRole('group', { name: 'View' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Grid' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('button', { name: 'List' }).getAttribute('aria-pressed')).toBe('false')
  })

  it('reports the segment chosen', () => {
    const onValueChange = vi.fn()
    render(<SegmentedControl label="View" options={OPTIONS} defaultValue="grid" onValueChange={onValueChange} />)

    fireEvent.click(screen.getByRole('button', { name: 'List' }))

    expect(onValueChange).toHaveBeenCalledWith('list')
  })

  it('keeps a segment chosen when the chosen one is pressed again', () => {
    const onValueChange = vi.fn()
    render(<SegmentedControl label="View" options={OPTIONS} value="grid" onValueChange={onValueChange} />)

    fireEvent.click(screen.getByRole('button', { name: 'Grid' }))

    expect(onValueChange).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Grid' }).getAttribute('aria-pressed')).toBe('true')
  })

  it('names an icon-only segment by its label', () => {
    render(<SegmentedControl label="Show" options={[{ value: 'films', label: 'Films', icon: FilmSlateIcon, iconOnly: true }]} />)

    expect(screen.getByRole('button', { name: 'Films' }).textContent).toBe('')
  })
})
