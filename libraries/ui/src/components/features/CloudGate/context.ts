import { createContext, useContext } from 'react'

import type { CloudGateConnection } from './useCloudGateRuntime'

export type CloudGateControls = {
  connection: CloudGateConnection,
  // Leaves the server the app is on and goes back to the gate's server picker.
  switchServer: () => void,
}

export const CloudGateContext = createContext<CloudGateControls | null>(null)

// Null outside a Cardinal-hosted build, where the app is served by its server and there is nothing to switch to.
export const useCloudGate = (): CloudGateControls | null => useContext(CloudGateContext)
