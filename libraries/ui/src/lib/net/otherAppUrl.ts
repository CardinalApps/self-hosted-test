import { AppBasePaths, CardinalApp } from '../env/cardinal'

import { MEDIA_SERVER_HOST, isRelayedConnection } from '../../../env'

/*
  Every Cardinal app but this one is served by the Media Server, under its own path there, so a
  link to one is absolute on the server's origin rather than a path on this page's. Those are the
  same origin only when the server serves this app too; a build Cardinal hosts is on its own domain
  and the server is wherever the user connected.

  Returns null when there is no way in. The relay is not one: it admits nothing without the cloud
  token, and a top-level navigation cannot carry a header, so a relayed session has no URL to
  offer for another app.
*/
export const getOtherAppUrl = (app: CardinalApp, path: string): string | null => {
  if (!MEDIA_SERVER_HOST || isRelayedConnection()) {
    return null
  }

  return `${MEDIA_SERVER_HOST}${AppBasePaths[app]}${path}`
}
