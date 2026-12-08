import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { StrictMode } from 'react'
import { configureStore } from '@reduxjs/toolkit'
import { Provider } from 'react-redux'
import { cleanup, fireEvent, render } from '@testing-library/react'

import drawerSlice from '../../../store/slices/drawer'
import modalSlice from '../../../store/slices/modal'

import Drawer from './Drawer'

const renderDrawer = (onClose: () => void) => {
  const store = configureStore({
    reducer: { drawer: drawerSlice.reducer, modal: modalSlice.reducer },
  })
  const view = render(
    <StrictMode>
      <Provider store={store}>
        <Drawer onClose={onClose}>Body</Drawer>
      </Provider>
    </StrictMode>,
  )

  return { store, view }
}

beforeEach(() => {
  const portal = document.createElement('div')
  portal.id = 'drawer-layer-portal'
  document.body.appendChild(portal)
})

afterEach(() => {
  cleanup()
  document.querySelector('#drawer-layer-portal')?.remove()
})

describe('Drawer', () => {
  it('stays open through a remount', () => {
    const onClose = vi.fn()
    const { store } = renderDrawer(onClose)

    expect(onClose).not.toHaveBeenCalled()
    expect(store.getState().drawer.open).toBe(true)
  })

  it('closes the drawer layer on unmount without calling onClose', () => {
    const onClose = vi.fn()
    const { store, view } = renderDrawer(onClose)

    view.unmount()

    expect(onClose).not.toHaveBeenCalled()
    expect(store.getState().drawer.open).toBe(false)
  })

  it('calls onClose once when the user closes it', () => {
    const onClose = vi.fn()
    const { store, view } = renderDrawer(onClose)

    fireEvent.click(document.querySelector('.drawer-close')!)
    view.unmount()

    expect(onClose).toHaveBeenCalledTimes(1)
    expect(store.getState().drawer.open).toBe(false)
  })
})
