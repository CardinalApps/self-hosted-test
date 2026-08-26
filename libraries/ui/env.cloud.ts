import { CloudService, getCloudServiceURL } from '@cardinalapps/topology/src/cloudEdge'

import { getMode } from './src/lib/env/mode'

const mode = getMode()

export const CLOUD_AUTH_HOST = getCloudServiceURL(mode, CloudService.AUTH)

export const ACCOUNT_APP_HOST = getCloudServiceURL(mode, CloudService.ACCOUNT)

/*
  The env module for builds that Cardinal hosts, swapped in for env.ts by the bundler. The app is
  no longer served by a media server, so the origin cannot come from the browser: it is whichever
  server the user picked, over whichever path the connection walk settled on, and it can change
  mid-session. It is null until then, and every consumer reads it per request or per connection.

  The two derivations above are repeated rather than re-exported from env.ts, because the alias
  that swaps this module in would turn an import of env.ts into an import of this file.
*/
export let MEDIA_SERVER_HOST: string | null = null

export function setMediaServerHost(origin: string | null): void {
  MEDIA_SERVER_HOST = origin === null ? null : origin.replace(/\/+$/, '')
}
