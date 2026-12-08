import { useSelector } from 'react-redux'

import { appSelectors } from '../store/slices/app'

import { CardinalApp } from '../lib/env/cardinal'
import { getOtherAppUrl } from '../lib/net/otherAppUrl'

import useMediaServerConnection from './useMediaServerConnection'

export type ContextAwareLink = {
  // Whether the destination is inside this app, and so a router link rather than a navigation
  internal: boolean,
  // Null when the destination cannot be reached from here, which callers render as no link at all
  path: string | null,
}

/**
 * Handles the base path in a link according to the env.
 *
 * @param destinationApp - The app we want to go to.
 * @param path - The path we want to go to, **not** including the base path, with a leading slash. E.g., /albums
 */
export default function useContextAwareLink(destinationApp: CardinalApp, path: string): ContextAwareLink {
  const currentApp = useSelector(appSelectors.app)
  const connection = useMediaServerConnection()

  if (currentApp !== destinationApp) {
    return {
      internal: false,
      path: getOtherAppUrl(destinationApp, path, connection),
    }
  }

  return {
    internal: true,
    path,
  }
}
