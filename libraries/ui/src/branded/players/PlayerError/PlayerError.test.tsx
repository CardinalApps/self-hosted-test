import { cleanup, render, screen } from '@testing-library/react'
import { Provider } from 'react-redux'
import { afterEach, describe, expect, it } from 'vitest'

import { store } from '../../../store'
import { PlayerError } from './PlayerError'

afterEach(cleanup)

const drawn = (node: React.ReactNode) => render(<Provider store={store}>{node}</Provider>)

describe('PlayerError', () => {
  it('puts focus on Retry', () => {
    drawn(<PlayerError title="Lost the connection" body="Try again." onRetry={() => {}} onClose={() => {}} />)

    expect(document.activeElement).toBe(screen.getByTestId('player-error-retry'))
  })

  it('puts focus on Close where there is no Retry, so the keyboard is never left behind', () => {
    drawn(<PlayerError title="Can't play this file" body="" onClose={() => {}} />)

    expect(document.activeElement).toBe(screen.getByTestId('player-close'))
  })
})
