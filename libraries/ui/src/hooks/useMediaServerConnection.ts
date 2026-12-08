import { useEffect, useState } from 'react'

import { currentConnection } from '../lib/mediaServer/connection'
import type { MediaServerConnection } from '../lib/mediaServer/connection'

import { subscribeToMediaServerHost } from '../../env'

/**
 * The server this app is talking to, and how. Anything rendered from the connection has to hear
 * when it moves, or it goes on showing what was true of the one before.
 */
export default function useMediaServerConnection(): MediaServerConnection {
  const [connection, setConnection] = useState(currentConnection)

  useEffect(() => {
    // The walk can settle before this mounts, and a self-hosted app is connected from the start
    setConnection(currentConnection())

    return subscribeToMediaServerHost((origin, kind) => setConnection({ origin, relayed: kind === 'relay', kind }))
  }, [])

  return connection
}
