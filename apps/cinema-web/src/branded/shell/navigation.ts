import { useCallback, useEffect, useRef } from 'react'
import { matchPath, useLocation, useNavigate } from 'react-router-dom'
import { ArrowClockwiseIcon, FilmSlateIcon, HouseIcon, TelevisionIcon } from '@cardinalapps/branding/icon'
import type { Glyph } from '@cardinalapps/branding/icon'

import * as routes from '../../routes'

export type TabId = 'watch-now' | 'movies' | 'tv' | 'history'

export type Tab = {
  id: TabId,
  root: string,
  // The pages opened from this tab, which keep it lit.
  sections: string[],
  icon: Glyph,
}

// The TV's tabs, in its order.
export const TABS: Tab[] = [
  { id: 'watch-now', root: routes.ROOT, sections: [], icon: HouseIcon },
  { id: 'movies', root: routes.MOVIES, sections: [routes.MOVIE], icon: FilmSlateIcon },
  { id: 'tv', root: routes.TV, sections: [routes.SHOW, routes.EPISODE], icon: TelevisionIcon },
  { id: 'history', root: routes.HISTORY, sections: [], icon: ArrowClockwiseIcon },
]

// The tabs whose lists the header's library switcher narrows, as the legacy pages that showed it.
export const SCOPED_TABS: TabId[] = ['watch-now', 'movies', 'tv']

// The tab a page belongs to, among `tabs`: a page of a tab the account can't open lights none.
export const tabAt = (pathname: string, tabs: Tab[] = TABS): { tab: Tab, atRoot: boolean } | undefined => {
  for (const tab of tabs) {
    if (matchPath(tab.root, pathname)) {
      return { tab, atRoot: true }
    }
    if (tab.sections.some((section) => matchPath(section, pathname))) {
      return { tab, atRoot: false }
    }
  }

  return undefined
}

/*
  Back, as the TV's Back key on a page: to where the person came from in the app, or, when the page
  was opened straight from a link, up to the tab it belongs to.
*/
export const useGoBack = () => {
  const navigate = useNavigate()
  const location = useLocation()

  return useCallback(() => {
    if (location.key !== 'default') {
      navigate(-1)
      return
    }
    navigate(tabAt(location.pathname)?.tab.root ?? routes.ROOT)
  }, [navigate, location])
}

const reselected = new EventTarget()

export const announceReselect = (id: TabId) => reselected.dispatchEvent(new CustomEvent(id))

/*
  Runs `onReselect` when the tab already showing its own page is chosen again, as the TV's Select
  on the showing tab: a page starts over (back to the top, default filters, fresh data).
*/
export const useTabReselect = (id: TabId, onReselect: () => void) => {
  const latest = useRef(onReselect)

  useEffect(() => {
    latest.current = onReselect
  })

  useEffect(() => {
    const listener = () => latest.current()
    reselected.addEventListener(id, listener)

    return () => reselected.removeEventListener(id, listener)
  }, [id])
}
