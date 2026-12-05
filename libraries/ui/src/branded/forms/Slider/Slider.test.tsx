import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { Slider } from './Slider'

// jsdom measures nothing, so Base UI keeps the thumb hidden until layout; the queries look past that.
describe('Slider', () => {
  afterEach(cleanup)

  it('names its thumb and carries the value', () => {
    render(<Slider label="Volume" defaultValue={40} />)

    const thumb = screen.getByRole('slider', { hidden: true })
    expect(thumb.getAttribute('aria-label')).toBe('Volume')
    expect(thumb).toHaveProperty('value', '40')
  })

  it('says its value in the words given', () => {
    render(<Slider label="Seek" max={60} defaultValue={30} valueText={(value) => `${value} of 60 seconds`} />)

    expect(screen.getByRole('slider', { hidden: true }).getAttribute('aria-valuetext')).toBe('30 of 60 seconds')
  })

  it('steps with the arrow keys and reports a number', () => {
    const onValueChange = vi.fn()
    render(<Slider label="Volume" defaultValue={40} step={5} onValueChange={onValueChange} />)

    fireEvent.keyDown(screen.getByRole('slider', { hidden: true }), { key: 'ArrowRight' })

    expect(onValueChange).toHaveBeenCalledWith(45)
  })

  it('takes a large step with Page Up', () => {
    const onValueChange = vi.fn()
    render(<Slider label="Volume" defaultValue={40} largeStep={20} onValueChange={onValueChange} />)

    fireEvent.keyDown(screen.getByRole('slider', { hidden: true }), { key: 'PageUp' })

    expect(onValueChange).toHaveBeenCalledWith(60)
  })

  it('draws the buffered track only when given one', () => {
    const { container, rerender } = render(<Slider label="Seek" defaultValue={10} />)
    expect(container.querySelector('[data-slot="slider-buffered"]')).toBeNull()

    rerender(<Slider label="Seek" defaultValue={10} max={200} buffered={50} />)
    const track = container.querySelector<HTMLElement>('[data-slot="slider-track"]')

    expect(container.querySelector('[data-slot="slider-buffered"]')).not.toBeNull()
    expect(track?.style.getPropertyValue('--slider-buffered')).toBe('25%')
  })

  it('previews the value under the pointer and hides it when the pointer leaves', () => {
    const { container } = render(<Slider label="Seek" max={100} defaultValue={0} preview={(value) => `at ${Math.round(value)}`} />)
    const control = container.querySelector<HTMLElement>('[data-slot="slider-control"]')!
    control.getBoundingClientRect = () => ({ left: 0, width: 200, top: 0, height: 20, right: 200, bottom: 20, x: 0, y: 0, toJSON: () => ({}) })

    fireEvent.pointerMove(control, { clientX: 50 })
    expect(screen.getByText('at 25')).toBeTruthy()

    fireEvent.pointerLeave(control)
    expect(screen.queryByText('at 25')).toBeNull()
  })

  it('hands the value under the pointer to onHover, and null when it leaves', () => {
    const onHover = vi.fn()
    const { container } = render(<Slider label="Seek" max={100} defaultValue={0} onHover={onHover} />)
    const control = container.querySelector<HTMLElement>('[data-slot="slider-control"]')!
    control.getBoundingClientRect = () => ({ left: 0, width: 200, top: 0, height: 20, right: 200, bottom: 20, x: 0, y: 0, toJSON: () => ({}) })

    fireEvent.pointerMove(control, { clientX: 100 })
    expect(onHover).toHaveBeenLastCalledWith(50)

    fireEvent.pointerLeave(control)
    expect(onHover).toHaveBeenLastCalledWith(null)
  })

  it('takes no focus or input while disabled', () => {
    render(<Slider label="Volume" defaultValue={40} disabled />)

    expect(screen.getByRole('slider', { hidden: true })).toHaveProperty('disabled', true)
  })
})
