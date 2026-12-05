import { useState } from 'react'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Provider } from 'react-redux'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { store } from '../../../store'
import { OptionsSheet, OptionsSheetProvider, useOptionsSheet } from './OptionsSheet'
import type { OnPick, PopoutSpec } from './OptionsSheet'

afterEach(cleanup)

const options = [
  { id: 'title', label: 'Title' },
  { id: 'added', label: 'Recently added' },
  { id: 'off', label: 'Unavailable', disabled: true },
]

const Anchored = (props: { onPick?: (id: string) => boolean | void, onClose?: () => void }) => {
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null)

  return (
    <Provider store={store}>
      <button ref={setAnchor} type="button" data-testid="trigger">Sort</button>
      {anchor && <OptionsSheet id="sort" title="Sort by" options={options} selectedId="added" open anchor={anchor} onPick={props.onPick ?? vi.fn()} onClose={props.onClose ?? vi.fn()} />}
    </Provider>
  )
}

const Opener = ({ spec, onPick }: { spec: PopoutSpec, onPick: OnPick }) => {
  const open = useOptionsSheet()

  return <button type="button" data-testid="trigger" onClick={(event) => open(spec, onPick, event)}>Options</button>
}

const withProvider = (spec: PopoutSpec, onPick: OnPick) => render(
  <Provider store={store}><OptionsSheetProvider><Opener spec={spec} onPick={onPick} /></OptionsSheetProvider></Provider>,
)

describe('OptionsSheet', () => {
  it('checks the option in effect, picks one and closes', async () => {
    const onPick = vi.fn()
    const onClose = vi.fn()
    render(<Anchored onPick={onPick} onClose={onClose} />)

    const popout = await screen.findByTestId('options-sheet')
    expect(popout.dataset.sheet).toBe('sort')
    const rows = screen.getAllByTestId('options-sheet-option')
    expect(rows.map((row) => row.dataset.option)).toEqual(['title', 'added', 'off'])
    expect(rows[1].getAttribute('aria-checked')).toBe('true')
    expect(rows[2]).toHaveProperty('disabled', true)

    fireEvent.click(rows[0])
    expect(onPick).toHaveBeenCalledWith('title')
    expect(onClose).toHaveBeenCalled()
  })

  it('stays open when the pick shows something else in place', async () => {
    const onClose = vi.fn()
    render(<Anchored onPick={() => true} onClose={onClose} />)

    fireEvent.click((await screen.findAllByTestId('options-sheet-option'))[0])
    expect(onClose).not.toHaveBeenCalled()
  })

  it('closes on Escape', async () => {
    const onClose = vi.fn()
    render(<Anchored onClose={onClose} />)

    fireEvent.keyDown(await screen.findByTestId('options-sheet'), { key: 'Escape' })
    await waitFor(() => expect(onClose).toHaveBeenCalled())
  })

  it('opens a nested choice in place, and goes back to the first', async () => {
    const picked = vi.fn()
    withProvider(
      { id: 'history', title: 'History', options: [{ id: 'sort-order', label: 'Sort order' }] },
      () => ({ spec: { id: 'sort-order', title: 'Sort order', options: [{ id: 'asc', label: 'Oldest first' }] }, onPick: picked }),
    )

    fireEvent.click(screen.getByTestId('trigger'))
    fireEvent.click(await screen.findByTestId('options-sheet-option'))
    await waitFor(() => expect(screen.getByTestId('options-sheet').dataset.sheet).toBe('sort-order'))

    fireEvent.click(screen.getByTestId('options-sheet-back'))
    await waitFor(() => expect(screen.getByTestId('options-sheet').dataset.sheet).toBe('history'))

    fireEvent.click(screen.getByTestId('options-sheet-option'))
    fireEvent.click(await screen.findByTestId('options-sheet-option'))
    expect(picked).toHaveBeenCalledWith('asc')
  })

  it('asks a question with a cancel and a destructive answer', async () => {
    const onPick = vi.fn()
    withProvider({ id: 'clear-all', kind: 'confirm', title: 'Clear?', cancel: { id: 'cancel', label: 'Cancel' }, confirm: { id: 'clear-all', label: 'Clear all' }, destructive: true }, onPick)

    fireEvent.click(screen.getByTestId('trigger'))
    const popout = await screen.findByTestId('options-sheet')
    const [cancel, confirm] = screen.getAllByTestId('options-sheet-option')
    expect(cancel.dataset.option).toBe('cancel')
    expect(confirm.dataset.option).toBe('clear-all')
    await waitFor(() => expect(document.activeElement).toBe(cancel))

    fireEvent.click(confirm)
    expect(onPick).toHaveBeenCalledWith('clear-all')
    await waitFor(() => expect(popout.isConnected).toBe(false))
  })

  it('closes when its own control is pressed again', async () => {
    withProvider({ id: 'sort', title: 'Sort by', options }, vi.fn())

    fireEvent.click(screen.getByTestId('trigger'))
    await screen.findByTestId('options-sheet')
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)))
    fireEvent.click(screen.getByTestId('trigger'))
    await waitFor(() => expect(screen.queryByTestId('options-sheet')).toBeNull())
  })
})
