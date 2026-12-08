/**
 * @file The store of addresses this build talks to: the Cardinal Cloud services, and the Media
 * Server. This is the default half of the pair the bundler swaps, env.cloud.ts being the one for
 * the builds Cardinal hosts. A self-hosted app is served by the Media Server it talks to, so that
 * origin is the browser's own and never moves. The API matches the cloud module so that consumers
 * need not know which they got - with a constant in place of the mutable state, and a subscription
 * that has nothing to report.
 */

import { CloudService, getCloudServiceURL, onDevPageHost } from '@cardinalapps/topology/src/cloudEdge'

import { getMode, MODE_DEV } from './src/lib/env/mode'

const mode = getMode()

// A self-hosted dev server started with CARDINAL_MEDIA_SERVER_ORIGIN set talks to that Media Server instead.
declare const __CARDINAL_DEV_MEDIA_SERVER__: string | undefined
const DEV_MEDIA_SERVER = typeof __CARDINAL_DEV_MEDIA_SERVER__ === 'undefined' ? 'http://localhost:3080' : __CARDINAL_DEV_MEDIA_SERVER__

export const CLOUD_AUTH_HOST = getCloudServiceURL(mode, CloudService.AUTH)

export const ACCOUNT_APP_HOST = getCloudServiceURL(mode, CloudService.ACCOUNT)

/*
  Production builds are served by the user's own media server, so the host is wherever the browser
  is pointed. Dev servers run against the media server's default port on the dev machine. The
  website imports this transitively and renders on the server, where there is no origin to point at
  and no media server to call.
*/
export const MEDIA_SERVER_HOST =
  mode === MODE_DEV ? onDevPageHost(DEV_MEDIA_SERVER)
    : typeof window === 'undefined' ? ''
      : window.location.origin

// A self-hosted app is served by the Media Server it talks to; nothing sits between them.
export const isRelayedConnection = (): boolean => false

// ...so there is no path to name, either. Null is what tells a cloud-only indicator to stay hidden.
export const getMediaServerConnectionKind = (): 'direct' | 'relay' | null => null

export type MediaServerHostListener = (origin: string | null, kind: 'direct' | 'relay' | null) => void

// The origin above never changes, so there is nothing for a subscriber to hear.
export const subscribeToMediaServerHost: (listener: MediaServerHostListener) => () => void = () => () => {}
