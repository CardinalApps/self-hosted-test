import { useEffect, useLayoutEffect, useState } from 'react'
import { useStore } from 'react-redux'
import { useToolbarState } from '@cardinalapps/ui/src/components/interaction/Toolbar/useToolbarState'
import type { ToolbarValues } from '@cardinalapps/ui/src/components/interaction/Toolbar/useToolbarState'
import { useAppDispatch } from '@cardinalapps/ui/src/hooks/useAppDispatch'
import { useAppSelector } from '@cardinalapps/ui/src/hooks/useAppSelector'
import { layoutActions, layoutSelectors } from '@cardinalapps/ui/src/store/slices/layout'
import { librarySelectors } from '@cardinalapps/ui/src/store/slices/library'
import { baseMediaServerApi } from '@cardinalapps/ui/src/store/apis/baseMediaServerApi'
import type { QueryCacheKey } from '@reduxjs/toolkit/query'
import type { MusicTracksOrderBy } from '@cardinalapps/ui/src/store/apis/musicTracks'

type MusicList = {
  toolbarName: string,
  virtualViewName: string,
  // What the legacy page's toolbar starts with and resets to.
  defaults: ToolbarValues,
  // The legacy toolbar's "order by" choices, in its order; none for a list that only flips direction.
  orderBy?: readonly string[],
  // Whether the legacy query filters by the header's library choice.
  libraryScoped: boolean,
  // The RTK endpoint the legacy query hook calls.
  endpoint: string,
}

/*
  The legacy lists' names, so a sort or a place saved in one build of the app is the one the other
  opens on.
*/
export const MUSIC_LISTS = {
  artists: {
    toolbarName: 'music-artists-toolbar',
    virtualViewName: 'artists-page',
    defaults: { order: 'ASC', orderBy: 'name' },
    orderBy: ['name', 'createdAt'],
    libraryScoped: true,
    endpoint: 'getInfiniteMusicArtists',
  },
  releases: {
    toolbarName: 'music-releases-toolbar',
    virtualViewName: 'releases-page',
    defaults: { order: 'ASC', orderBy: 'title' },
    orderBy: ['title', 'createdAt'],
    libraryScoped: true,
    endpoint: 'getInfiniteMusicReleases',
  },
  tracks: {
    toolbarName: 'tracks-toolbar',
    virtualViewName: 'tracks-page',
    defaults: { order: 'ASC', orderBy: 'title' },
    orderBy: ['title', 'createdAt', 'playCount', 'trackNumber', 'duration', 'bitrate'] satisfies MusicTracksOrderBy[],
    libraryScoped: true,
    endpoint: 'getInfiniteMusicTracks',
  },
  history: {
    toolbarName: 'music-history-toolbar',
    virtualViewName: 'music-history-page',
    defaults: { order: 'DESC' },
    libraryScoped: false,
    endpoint: 'getInfiniteMusicHistory',
  },
} satisfies Record<string, MusicList>

type CachedQuery = { endpointName?: string, data?: { pageParams?: { skip?: number }[] } }

export type MusicListName = keyof typeof MUSIC_LISTS

/**
 * A legacy infinite list's state for a branded page: its toolbar (seeded, changed and reset as the
 * legacy toolbar does), the list's total, and the key its body mounts under.
 *
 * The body calls the legacy page's query hook, so it must be keyed by `listKey` and rendered only
 * while `ready`. A new sort, a Reset that changes it, or a new library choice is a new list, which
 * opens at its top as the legacy list does: the old body goes at once (left mounted, it would page
 * the old order back to its top), the saved place moves to the top, and the new body's query
 * starts on the first page. Nothing of the old order is fetched.
 */
export const useMusicInfiniteList = (list: MusicListName) => {
  const config: MusicList = MUSIC_LISTS[list]
  const { toolbarName, virtualViewName, defaults, libraryScoped } = config
  const dispatch = useAppDispatch()
  const store = useStore()
  const toolbar = useToolbarState({ name: toolbarName, defaults, virtualViewName })
  const libraries = useAppSelector(librarySelectors.current)
  const values = { ...defaults, ...toolbar.values }
  const listKey = [values.orderBy, values.order, libraryScoped ? (libraries ?? []).join(',') : ''].join('|')

  const savedView = () => layoutSelectors.virtualViews(store.getState() as never)?.[virtualViewName]
  const [mountedKey, setMountedKey] = useState(listKey)
  const [total, setTotal] = useState<number | undefined>(() => savedView()?.total || undefined)

  /*
    An order seen before may still be cached around the place it was left. Opened at the top, it
    would page back from there one request at a time, so it is forgotten and starts afresh.
  */
  const dropCachedWindows = () => {
    const queries = (store.getState() as { api?: { queries?: Record<string, CachedQuery | undefined> } }).api?.queries ?? {}
    Object.entries(queries).forEach(([queryCacheKey, entry]) => {
      if (entry?.endpointName === config.endpoint && (entry.data?.pageParams?.[0]?.skip ?? 0) > 0) {
        dispatch(baseMediaServerApi.internalActions.removeQueryResult({ queryCacheKey: queryCacheKey as QueryCacheKey }))
      }
    })
  }

  useLayoutEffect(() => {
    if (mountedKey === listKey) {
      return
    }
    dropCachedWindows()
    dispatch(layoutActions.setVirtualView({
      name: virtualViewName,
      value: { start: 1, end: 1, offset: 0, total: savedView()?.total ?? 0 },
    }))
    window.scrollTo({ top: 0 })
    setMountedKey(listKey)
  }, [listKey])

  // What the body reports once its query has answered.
  const onTotal = (next: number) => setTotal(next)

  return {
    ...config,
    toolbar,
    values,
    listKey,
    ready: !!toolbar.values && mountedKey === listKey,
    total,
    onTotal,
  }
}

/**
 * The body's half: tell the page the list's total once the query has answered.
 */
export const useReportTotal = (onTotal: (total: number) => void, query: { isSuccess: boolean, data?: { pages?: [unknown[], number][] } }) => {
  const total = query.data?.pages?.[0]?.[1] ?? 0
  useEffect(() => {
    if (query.isSuccess) {
      onTotal(total)
    }
  }, [query.isSuccess, total])
}
