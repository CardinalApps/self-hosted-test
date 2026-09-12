import { useCallback } from 'react'
import { useSelector } from 'react-redux'

import { appSelectors } from '../store/slices/app'
import { getAppFromBuild, getAppFromUrl } from '../lib/env/cardinal'
import { getAppUrl } from '../lib/net/router'

/**
 * Builds the path of a route in the app that is running. A link to another Cardinal app is not a
 * path on this origin at all, so it goes through useContextAwareLink instead.
 */
export default function useAppUrl() {
  const appInStore = useSelector(appSelectors.app)
  // The store is authoritative, but it is populated on mount; the other two cover the render before that
  const app = appInStore ?? getAppFromBuild() ?? getAppFromUrl()

  return useCallback(
    (route: Parameters<typeof getAppUrl>[0], options?: { params?: Record<string, string> }) => {
      return getAppUrl(route, { ...options, app })
    },
    [app],
  )
}
