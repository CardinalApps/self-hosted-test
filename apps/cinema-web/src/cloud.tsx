import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { Provider } from 'react-redux'

import AppRoot from './components/AppRoot'

import CloudGate from '@cardinalapps/ui/src/components/features/CloudGate'
import CrashError from '@cardinalapps/ui/src/components/layout/CrashError'
import { ErrorBoundary } from '@cardinalapps/ui/src/lib/react-error-boundary'
import { store } from '@cardinalapps/ui/src/store'
import { appActions } from '@cardinalapps/ui/src/store/slices/app'
import { CardinalApp } from '@cardinalapps/ui/src/lib/env/cardinal'

import { CARDINAL_CLOUD_APP_ID } from './env'

import '@cardinalapps/ui/public/styles/global.css'
import '@cardinalapps/ui/public/styles/fonts.css'
import '@cardinalapps/ui/public/styles/reset.css'
import '@cardinalapps/ui/public/styles/themes.css'
import '@cardinalapps/ui/public/styles/forms.css'
import '@cardinalapps/ui/public/styles/themes/Light.css'
import '@cardinalapps/ui/public/styles/themes/Dark.css'
import '@cardinalapps/ui/public/fonts/FontAwesome/css/all.css'

/*
  The entry for the build Cardinal hosts. The self-hosted entry (main.tsx) mounts the app straight
  away because its server is the origin it was served from; here there is no server until the user
  signs in and picks one, so CloudGate goes first and the app mounts against whatever it connects to.
*/
const el = document.getElementById("root")
if (el) {
  const root = createRoot(el)
  store.dispatch(appActions.setCloudHosted(true))
  root.render(
    <StrictMode>
      <Provider store={store}>
        <ErrorBoundary fallback={<CrashError />}>
          <BrowserRouter basename="/">
            <CloudGate
              app={CardinalApp.CINEMA}
              appName="Cardinal Cinema"
              cardinalAppId={CARDINAL_CLOUD_APP_ID}
            >
              {(connection) => (
                <AppRoot
                  basePath="/"
                  cardinalAppId={CARDINAL_CLOUD_APP_ID}
                  adminUrl={`${connection.origin}/admin`}
                />
              )}
            </CloudGate>
          </BrowserRouter>
        </ErrorBoundary>
      </Provider>
    </StrictMode>,
  )
} else {
  throw new Error("Could not find root element")
}
