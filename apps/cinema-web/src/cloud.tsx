import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { Provider } from 'react-redux'

import { store } from '@cardinalapps/ui/src/store'
import { appActions } from '@cardinalapps/ui/src/store/slices/app'

import AppRoot from './AppRoot'

import './root.css'

const el = document.getElementById('root')
if (el) {
  store.dispatch(appActions.setCloudHosted(true))
  createRoot(el).render(
    <StrictMode>
      <Provider store={store}>
        <BrowserRouter basename="/">
          <AppRoot cloud />
        </BrowserRouter>
      </Provider>
    </StrictMode>,
  )
} else {
  throw new Error('Could not find root element')
}
