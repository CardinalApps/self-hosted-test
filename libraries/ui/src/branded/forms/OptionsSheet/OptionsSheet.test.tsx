import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Provider } from 'react-redux'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { store } from '../../../store'
import { OptionsSheet } from './OptionsSheet'

afterEach(cleanup)

const options = [
  { id: 'title', label: 'Title' },
  { id: 'added', label: 'Recently added' },
  { id: 'off', label: 'Unavailable', disabled: true },
]

describe('OptionsSheet', () => {
  it('checks the option in effect, picks one and closes', async () => {
    const onPick = vi.fn()
    const onClose = vi.fn()
    render(<Provider store={store}><OptionsSheet id="sort" title="Sort by" options={options} selectedId="added" open onPick={onPick} onClose={onClose} /></Provider>)

    const sheet = await screen.findByTestId('options-sheet')
    expect(sheet.dataset.sheet).toBe('sort')
    const rows = screen.getAllByTestId('options-sheet-option')
    expect(rows.map((row) => row.dataset.option)).toEqual(['title', 'added', 'off'])
    expect(rows[1].getAttribute('aria-checked')).toBe('true')
    expect(rows[2]).toHaveProperty('disabled', true)

    fireEvent.click(rows[0])
    expect(onPick).toHaveBeenCalledWith('title')
    expect(onClose).toHaveBeenCalled()
  })

  it('closes on Escape', async () => {
    const onClose = vi.fn()
    render(<Provider store={store}><OptionsSheet id="sort" title="Sort by" options={options} open onPick={vi.fn()} onClose={onClose} /></Provider>)

    fireEvent.keyDown(await screen.findByTestId('options-sheet'), { key: 'Escape' })
    await waitFor(() => expect(onClose).toHaveBeenCalled())
  })
})
