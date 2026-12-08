import { FilmSlateIcon } from '@cardinalapps/branding/icon'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { EmptyState } from './EmptyState'

describe('EmptyState', () => {
  afterEach(cleanup)

  it('heads itself with its title and says why', () => {
    render(<EmptyState icon={FilmSlateIcon} title="No films yet">Scan a library to add some.</EmptyState>)

    expect(screen.getByRole('heading', { name: 'No films yet' })).toBeTruthy()
    expect(screen.getByText('Scan a library to add some.')).toBeTruthy()
  })

  it('shows its action', () => {
    render(<EmptyState title="No films yet" action={<button type="button">Add a library</button>} />)

    expect(screen.getByRole('button', { name: 'Add a library' })).toBeTruthy()
  })

  it('leaves out the parts it is not given', () => {
    const { container } = render(<EmptyState title="No films yet" />)

    expect(container.querySelector('p')).toBeNull()
    expect(container.querySelector('svg')).toBeNull()
  })
})
