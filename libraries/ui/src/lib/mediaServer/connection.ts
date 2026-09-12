import { MEDIA_SERVER_HOST, isRelayedConnection } from '../../../env'

export type MediaServerConnection = {
  origin: string | null,
  // Whether the origin is the relay's rather than the Media Server's own
  relayed: boolean,
}

/*
  The connection as it stands. A self-hosted app is served by the server it talks to and never
  moves; a Cardinal-hosted one connects to whichever server the user picked, over whichever path
  the walk settled on, and can move to another mid-session - useMediaServerConnection hears that.
*/
export const currentConnection = (): MediaServerConnection => ({
  origin: MEDIA_SERVER_HOST,
  relayed: isRelayedConnection(),
})
