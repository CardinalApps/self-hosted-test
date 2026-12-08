import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { StrictMode } from 'react'
import { configureStore } from '@reduxjs/toolkit'
import { Provider } from 'react-redux'
import { cleanup, render } from '@testing-library/react'

import modalSlice from '../../../store/slices/modal'

import Modal from './Modal'

const renderModal = (props: { canClose?: boolean, onClose?: () => void } = {}) => {
  const store = configureStore({ reducer: { modal: modalSlice.reducer } })
  const view = render(
    <StrictMode>
      <Provider store={store}>
        <Modal {...props}>Body</Modal>
      </Provider>
    </StrictMode>,
  )

  return { store, view }
}

beforeEach(() => {
  const portal = document.createElement('div')
  portal.id = 'modal-layer-portal'
  document.body.appendChild(portal)
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  document.querySelector('#modal-layer-portal')?.remove()
})

describe('Modal', () => {
  it('stays open through a remount', () => {
    const onClose = vi.fn()
    const { store } = renderModal({ onClose })

    expect(onClose).not.toHaveBeenCalled()
    expect(store.getState().modal.open).toBe(true)
  })

  it('closes the modal layer on unmount without calling onClose', () => {
    const onClose = vi.fn()
    const { store, view } = renderModal({ onClose })

    view.unmount()

    expect(onClose).not.toHaveBeenCalled()
    expect(store.getState().modal.open).toBe(false)
  })

  it('closes the modal layer on unmount when the user cannot close it', () => {
    const { store, view } = renderModal({ canClose: false })

    view.unmount()

    expect(store.getState().modal.open).toBe(false)
  })

  it('leaves no timers behind when it unmounts', () => {
    vi.useFakeTimers()
    const { view } = renderModal()

    view.unmount()

    expect(vi.getTimerCount()).toBe(0)
  })
})
