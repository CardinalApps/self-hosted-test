import { useToolbarState } from '@cardinalapps/ui/src/components/interaction/Toolbar/useToolbarState'
import type { ToolbarValues } from '@cardinalapps/ui/src/components/interaction/Toolbar/useToolbarState'
import type { MusicTracksOrderBy } from '@cardinalapps/ui/src/store/apis/musicTracks'

type MusicList = {
  toolbarName: string,
  virtualViewName: string,
  // What the legacy page's toolbar starts with and resets to.
  defaults: ToolbarValues,
  // The legacy toolbar's "order by" choices, in its order; none for a list that only flips direction.
  orderBy?: readonly string[],
}

/*
  The legacy lists' names, so a sort or a place saved in one build of the app is the one the other
  opens on.
*/
export const MUSIC_LISTS = {
  tracks: {
    toolbarName: 'tracks-toolbar',
    virtualViewName: 'tracks-page',
    defaults: { order: 'ASC', orderBy: 'title' },
    orderBy: ['title', 'createdAt', 'playCount', 'trackNumber', 'duration', 'bitrate'] satisfies MusicTracksOrderBy[],
  },
  history: {
    toolbarName: 'music-history-toolbar',
    virtualViewName: 'music-history-page',
    defaults: { order: 'DESC' },
  },
} satisfies Record<string, MusicList>

export type MusicListName = keyof typeof MUSIC_LISTS

/**
 * A legacy infinite list's state for a branded page: its toolbar (seeded, changed and reset as the
 * legacy toolbar does) and its query, which `useQuery` (the legacy page's own hook) makes from the
 * list's view and toolbar names.
 */
export const useMusicInfiniteList = <Q>(list: MusicListName, useQuery: (virtualViewName: string, toolbarName: string) => Q) => {
  const config: MusicList = MUSIC_LISTS[list]
  const toolbar = useToolbarState({ name: config.toolbarName, defaults: config.defaults, virtualViewName: config.virtualViewName })
  const query = useQuery(config.virtualViewName, config.toolbarName)

  return { ...config, toolbar, query }
}
