import { CloudService, getCloudServiceBrowserURL } from '@cardinalapps/topology/src/cloudEdge'

import { getMode } from './src/lib/env/mode'

const mode = getMode()

/*
  The browser-facing addresses, not the ones servers dial: pages Cardinal hosts sit on
  cardinalapps.cloud with the portal and the IDP, so the IDP's session cookie is first-party to
  them. env.ts keeps the server addresses because self-hosted bundles in the field open that exact
  portal origin as their SSO popup.
*/
export const CLOUD_AUTH_HOST = getCloudServiceBrowserURL(mode, CloudService.AUTH)

export const ACCOUNT_APP_HOST = getCloudServiceBrowserURL(mode, CloudService.ACCOUNT)

/*
  The env module for builds that Cardinal hosts, swapped in for env.ts by the bundler. The app is
  no longer served by a media server, so the origin cannot come from the browser: it is whichever
  server the user picked, over whichever path the connection walk settled on, and it can change
  mid-session. It is null until then, and every consumer reads it per request or per connection.
*/
export let MEDIA_SERVER_HOST: string | null = null

export function setMediaServerHost(origin: string | null): void {
  MEDIA_SERVER_HOST = origin === null ? null : origin.replace(/\/+$/, '')
}
