import { composeStories } from '@storybook/react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { Provider } from 'react-redux'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { store } from '../../../store'
import { ColorField } from '../ColorField'
import { NumberField } from '../NumberField'
import { Swatches } from '../Swatches'
import * as stories from './SettingRow.stories'

const { Settings } = composeStories(stories)

describe('settings rows', () => {
  afterEach(cleanup)

  it('names each control by its row', () => {
    render(<Provider store={store}><Settings /></Provider>)

    expect(screen.getByRole('switch', { name: 'Glass' })).toBeTruthy()
    expect(screen.getByRole('radiogroup', { name: 'Accent' })).toBeTruthy()
    expect(screen.getByRole('textbox', { name: 'Page' })).toBeTruthy()
    expect(screen.getByRole('textbox', { name: 'Playback timeout' }).getAttribute('aria-describedby')).toBeTruthy()
  })
})

describe('NumberField', () => {
  afterEach(cleanup)

  it('hands on a typed number once, on Enter, within its bounds', () => {
    const onCommit = vi.fn()
    render(<Provider store={store}><NumberField value={8000} min={250} max={30000} onCommit={onCommit} aria-labelledby="x" /></Provider>)
    const input = screen.getByRole('textbox')

    fireEvent.change(input, { target: { value: '9000' } })
    fireEvent.keyDown(input, { key: 'Enter' })

    expect(onCommit).toHaveBeenCalledTimes(1)
    expect(onCommit).toHaveBeenCalledWith(9000)
  })

  it('steps with its buttons, and hands the number on when focus leaves the field', () => {
    const onCommit = vi.fn()
    render(<Provider store={store}><NumberField value={1} min={1} max={10} onCommit={onCommit} /></Provider>)

    fireEvent.click(screen.getByRole('button', { name: 'Increase' }))
    expect(onCommit).not.toHaveBeenCalled()

    fireEvent.focusOut(screen.getByRole('textbox'))
    expect(onCommit).toHaveBeenCalledWith(2)
  })

  it('never commits on a key alone, and Esc puts the saved value back', () => {
    const onCommit = vi.fn()
    render(<Provider store={store}><NumberField value={8000} min={250} max={30000} onCommit={onCommit} /></Provider>)
    const input = screen.getByRole('textbox')

    fireEvent.change(input, { target: { value: '30000' } })
    fireEvent.keyDown(input, { key: 'Escape' })
    const fresh = screen.getByRole('textbox') as HTMLInputElement
    fireEvent.focusOut(fresh)

    expect(onCommit).not.toHaveBeenCalled()
    expect(fresh.value).toBe('8000')
  })
})

describe('Swatches', () => {
  afterEach(cleanup)

  it('checks the swatch in effect and reports another', () => {
    const onValueChange = vi.fn()
    render(<Swatches swatches={[{ value: '#cc4c43', label: 'Cardinal' }, { value: '#2da964', label: 'Fresh Breath' }]} value="#CC4C43" onValueChange={onValueChange} />)

    expect(screen.getByRole('radio', { name: 'Cardinal' }).getAttribute('aria-checked')).toBe('true')
    fireEvent.click(screen.getByRole('radio', { name: 'Fresh Breath' }))
    expect(onValueChange).toHaveBeenCalledWith('#2da964')
  })
})

describe('ColorField', () => {
  afterEach(cleanup)

  it('keeps a value that is not a colour to itself', () => {
    const onCommit = vi.fn()
    render(<ColorField value="#ffffff" onCommit={onCommit} />)
    const input = screen.getByRole('textbox')

    fireEvent.change(input, { target: { value: 'nope; }' } })
    fireEvent.blur(input)

    expect(onCommit).not.toHaveBeenCalled()
    expect((input as HTMLInputElement).value).toBe('#ffffff')
  })
})
