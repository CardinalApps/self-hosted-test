import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { Provider } from 'react-redux'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { store } from '../../../store'
import { WhosWatchingSheet } from './WhosWatchingSheet'
import type { WhosWatchingSheetProps } from './WhosWatchingSheet'
import type { WhosWatchingCandidate } from '../../../components/features/CloudGate/whosWatching'

const cardinal: WhosWatchingCandidate = { kind: 'cardinal', name: 'Brian', last: true }
const dana: WhosWatchingCandidate = { kind: 'local', localUserId: 'local-2', username: 'dana', name: 'Dana', last: false }
const guest: WhosWatchingCandidate = { kind: 'guest', localUserId: 'local-guest', last: false }
const typed: WhosWatchingCandidate = { kind: 'sign-in' }

const sheet = (overrides: Partial<WhosWatchingSheetProps> = {}) => {
  const props: WhosWatchingSheetProps = {
    open: true,
    onClose: vi.fn(),
    serverName: 'Basement',
    candidates: [cardinal, dana, typed, guest],
    publicUsers: 'known',
    onSignIn: vi.fn(),
    ...overrides,
  }
  render(<Provider store={store}><WhosWatchingSheet {...props} /></Provider>)
  return props
}

const typeInto = (label: RegExp, value: string) => {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}

afterEach(cleanup)

describe('WhosWatchingSheet', () => {
  it('offers the Cardinal account, the remembered accounts, a username and password and Guest', () => {
    sheet()

    for (const testId of ['whos-watching-cardinal', 'whos-watching-local', 'whos-watching-sign-in', 'whos-watching-guest']) {
      expect(screen.getByTestId(testId)).toBeTruthy()
    }
  })

  it('signs in as the Cardinal account or Guest at once', () => {
    const props = sheet()

    fireEvent.click(screen.getByTestId('whos-watching-cardinal'))
    fireEvent.click(screen.getByTestId('whos-watching-guest'))

    expect(props.onSignIn).toHaveBeenNthCalledWith(1, cardinal)
    expect(props.onSignIn).toHaveBeenNthCalledWith(2, guest)
  })

  it('asks a remembered local account for its password, with its username filled in', () => {
    const props = sheet()

    fireEvent.click(screen.getByTestId('whos-watching-local'))
    expect((screen.getByLabelText(/username/i) as HTMLInputElement).value).toBe('dana')
    typeInto(/password/i, 'hunter2')
    fireEvent.submit(screen.getByLabelText(/password/i).closest('form')!)

    expect(props.onSignIn).toHaveBeenCalledWith(dana, { username: 'dana', password: 'hunter2' })
  })

  it('refuses an empty username itself, and goes back to the list', () => {
    const props = sheet()

    fireEvent.click(screen.getByTestId('whos-watching-sign-in'))
    fireEvent.submit(screen.getByLabelText(/password/i).closest('form')!)
    expect(props.onSignIn).not.toHaveBeenCalled()

    fireEvent.click(screen.getByTestId('credentials-back'))
    expect(screen.getByTestId('whos-watching-cardinal')).toBeTruthy()
  })

  it('holds every choice while one signs in', () => {
    sheet({ signingInAs: cardinal })

    expect((screen.getByTestId('whos-watching-cardinal') as HTMLButtonElement).getAttribute('aria-busy')).toBe('true')
    expect((screen.getByTestId('whos-watching-guest') as HTMLButtonElement).disabled).toBe(true)
  })

  it('says it is still asking the server about Guest', () => {
    sheet({ publicUsers: 'checking', candidates: [cardinal, typed] })

    expect(screen.getByTestId('whos-watching-checking')).toBeTruthy()
  })

  it('keeps the reason a sign-in failed', () => {
    sheet({ failure: 'unlinked' })

    expect(screen.getByTestId('cloud-gate-failure').dataset.failure).toBe('unlinked')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('closes from its close button', () => {
    const props = sheet()

    fireEvent.click(screen.getByTestId('whos-watching-close'))

    expect(props.onClose).toHaveBeenCalled()
  })
})
