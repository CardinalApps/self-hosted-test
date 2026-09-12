/**
 * @file The store of addresses this build talks to: the Cardinal Cloud services, and the Media
 * Server. Swapped in for env.ts by the bundler for the builds Cardinal hosts, which are not served
 * by a Media Server and so cannot read its origin from the browser. That origin is whichever server
 * the user picked, over whichever path the connection walk settled on, so it is mutable state with
 * a subscription rather than a constant: the walk writes it, and readers either read it per call or
 * listen for the move. Anything holding a URL built from it goes stale otherwise.
 */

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

export type MediaServerConnectionKind = 'direct' | 'relay'

export type MediaServerHostListener = (origin: string | null, kind: MediaServerConnectionKind | null) => void

let connectionKind: MediaServerConnectionKind | null = null

const listeners = new Set<MediaServerHostListener>()

export function setMediaServerHost(origin: null): void
export function setMediaServerHost(origin: string, kind: MediaServerConnectionKind): void
export function setMediaServerHost(origin: string | null, kind: MediaServerConnectionKind = 'direct'): void {
  const nextOrigin = origin === null ? null : origin.replace(/\/+$/, '')
  const nextKind = origin === null ? null : kind
  const changed = nextOrigin !== MEDIA_SERVER_HOST || nextKind !== connectionKind

  MEDIA_SERVER_HOST = nextOrigin
  connectionKind = nextKind

  if (changed) {
    listeners.forEach((listener) => listener(nextOrigin, nextKind))
  }
}

/*
  Hears every move to another origin, or to another path to the same one. Requests read the origin
  per call and follow it on their own; this is for the streams a media element is already playing,
  which keep the URL they were created with. Returns the unsubscribe.
*/
export function subscribeToMediaServerHost(listener: MediaServerHostListener): () => void {
  listeners.add(listener)

  return () => {
    listeners.delete(listener)
  }
}

/*
  Whether the origin is the relay's rather than the Media Server's own. The relay admits nothing
  without the cloud token, and a load a media element makes by plain URL cannot carry it in a
  header, so those URLs get it in the query on this path and on this path only.
*/
export const isRelayedConnection = (): boolean => connectionKind === 'relay'
