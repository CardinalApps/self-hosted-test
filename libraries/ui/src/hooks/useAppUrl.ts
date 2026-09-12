import { useCallback } from 'react'
import { useSelector } from 'react-redux'

import { appSelectors } from '../store/slices/app'
import { getAppFromUrl } from '../lib/env/cardinal'
import { getAppUrl, BasePaths } from '../lib/net/router'

type AppUrlOptions = Parameters<typeof getAppUrl>[1]

/**
 * Builds a URL for a route, from the app that is doing the linking. Pass `app` in the options to
 * link to another Cardinal app, which adds that app's base path.
 */
export default function useAppUrl() {
  const appInStore = useSelector(appSelectors.app)
  // The store is authoritative, but it is populated on mount; the URL covers the render before that
  const currentApp = (appInStore ?? getAppFromUrl()) as keyof typeof BasePaths | undefined

  return useCallback(
    (route: Parameters<typeof getAppUrl>[0], options?: Omit<AppUrlOptions, 'currentApp'>) => {
      return getAppUrl(route, { ...options, currentApp })
    },
    [currentApp],
  )
}
