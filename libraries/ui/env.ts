import { CloudService, getCloudServiceURL } from '@cardinalapps/topology/src/cloudEdge'

import { getMode, MODE_DEV } from './src/lib/env/mode'

const mode = getMode()

export const CLOUD_AUTH_HOST = getCloudServiceURL(mode, CloudService.AUTH)

export const ACCOUNT_APP_HOST = getCloudServiceURL(mode, CloudService.ACCOUNT)

/*
  Production builds are served by the user's own media server, so the host is wherever the browser
  is pointed. Dev servers run against the media server's default local port. The website imports
  this transitively and renders on the server, where there is no origin to point at and no media
  server to call.
*/
export const MEDIA_SERVER_HOST =
  mode === MODE_DEV ? 'http://localhost:3080'
    : typeof window === 'undefined' ? ''
      : window.location.origin

// A self-hosted app is served by the Media Server it talks to; nothing sits between them.
export const isRelayedConnection = (): boolean => false

export type MediaServerHostListener = (origin: string | null, kind: 'direct' | 'relay' | null) => void

// The origin above never changes, so there is nothing for a subscriber to hear.
export const subscribeToMediaServerHost: (listener: MediaServerHostListener) => () => void = () => () => {}
