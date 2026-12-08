import { useState } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { Provider } from 'react-redux'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { store } from '../../../store'
import { Popout } from './Popout'

afterEach(cleanup)

const Anchored = ({ onClose }: { onClose: () => void }) => {
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null)

  return (
    <Provider store={store}>
      <button ref={setAnchor} type="button">Change artwork</button>
      {anchor && (
        <Popout open anchor={anchor} title="Change artwork" subtitle="Sintel" onClose={onClose} data-testid="popout">
          <button type="button">Inside</button>
        </Popout>
      )}
    </Provider>
  )
}

describe('Popout', () => {
  it('names itself by its title, says what it is about, and holds its content', async () => {
    render(<Anchored onClose={vi.fn()} />)

    const popout = await screen.findByTestId('popout')
    expect(popout.getAttribute('data-slot')).toBe('popout')
    expect(screen.getByRole('dialog', { name: 'Change artwork' })).toBe(popout)
    expect(screen.getByText('Sintel')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Inside' })).toBeTruthy()
  })

  it('closes from its Close button', async () => {
    const onClose = vi.fn()
    render(<Anchored onClose={onClose} />)

    fireEvent.click(await screen.findByTestId('popout-close'))
    expect(onClose).toHaveBeenCalled()
  })
})
