import type { ReactNode } from 'react'

import { CloudGateContext } from './context'
import type { CloudGateConnection, CloudGateRuntime } from './useCloudGateRuntime'

export type CloudGateAppProps = {
  runtime: CloudGateRuntime,
  children: ReactNode | ((connection: CloudGateConnection) => ReactNode),
}

// The app, handed over: what every view of the gate renders once the runtime says the app may mount.
function CloudGateApp({ runtime, children }: CloudGateAppProps) {
  const connection = runtime.live!

  return (
    <CloudGateContext.Provider value={{ connection, switchServer: runtime.switchServer }}>
      {typeof children === 'function' ? children(connection) : children}
    </CloudGateContext.Provider>
  )
}

export default CloudGateApp
