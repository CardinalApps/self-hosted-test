import { AppBasePaths, AppDevPorts, CardinalApp } from '../env/cardinal'
import { getMode, MODE_DEV } from '../env/mode'
import type { MediaServerConnection } from '../mediaServer/connection'

/*
  Where an app's pages are. In a build that is the Media Server, which serves them all from one
  origin under their own paths. In dev there is no such origin: each app has its own HMR server on
  its own port, and the Media Server serves none of them. The host stays the browser's own, so a
  dev server reached across the LAN hands out links to that same address rather than to localhost.
*/
const appOrigin = (app: CardinalApp, connection: MediaServerConnection): string => {
  if (getMode() !== MODE_DEV) {
    return connection.origin as string
  }

  const host = typeof window === 'undefined' ? 'localhost' : window.location.hostname

  return `http://${host}:${AppDevPorts[app]}`
}

/*
  Every Cardinal app but this one is served elsewhere, so a link to one is absolute rather than a
  path on this page's origin: the server serves this app from the same place only when it serves
  this app at all, and a build Cardinal hosts is on its own domain.

  Returns null when there is no way in. The relay is not one: it admits nothing without the cloud
  token, and a top-level navigation cannot carry a header, so a relayed session has no URL to
  offer for another app.
*/
export const getOtherAppUrl = (
  app: CardinalApp,
  path: string,
  connection: MediaServerConnection,
): string | null => {
  if (!connection.origin || connection.relayed) {
    return null
  }

  return `${appOrigin(app, connection)}${AppBasePaths[app]}${path}`
}
