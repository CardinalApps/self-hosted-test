import { useAppSelector } from '@cardinalapps/ui/src/hooks/useAppSelector'
import { librarySelectors } from '@cardinalapps/ui/src/store/slices/library'
import { useGetMusicTracksQuery } from '@cardinalapps/ui/src/store/apis/musicTracks'
import type { MusicTrackType } from '@cardinalapps/ui/src/store/apis/musicTracks'
import { useGetMusicReleasesQuery } from '@cardinalapps/ui/src/store/apis/musicReleases'
import type { MusicReleaseType } from '@cardinalapps/ui/src/store/apis/musicReleases'
import { useGetMusicArtistsQuery } from '@cardinalapps/ui/src/store/apis/musicArtists'
import type { MusicArtistType } from '@cardinalapps/ui/src/store/apis/musicArtists'

/*
  The queries behind Listen Now's shelves, shared by the legacy blocks and the branded page so both
  ask the server the same things. Each returns the query and its rows (`items`).
*/

export const SHELF_TAKE = 40
export const HOT_TRACKS_PER_PAGE = 8
export const NEWEST_ARTISTS = 6

const useLibraryFilter = () => {
  const libraries = useAppSelector(librarySelectors.current)

  return libraries?.length ? { libraries } : {}
}

const rows = <T>(data: unknown): T[] => (Array.isArray(data) ? data[0] : [])

export const useMostPlayedTracks = () => {
  const query = useGetMusicTracksQuery({ orderBy: 'playCount', order: 'DESC', take: SHELF_TAKE, ...useLibraryFilter() })

  return { ...query, items: rows<MusicTrackType>(query.data) }
}

export const useFavoriteTracks = () => {
  const query = useGetMusicTracksQuery({ favorites: true, orderBy: 'favoritedAt', order: 'DESC', take: SHELF_TAKE, ...useLibraryFilter() })

  return { ...query, items: rows<MusicTrackType>(query.data) }
}

export const useHotTracks = () => {
  const query = useGetMusicTracksQuery({ hot: true, orderBy: 'hotPlays', order: 'DESC', take: HOT_TRACKS_PER_PAGE * 5, ...useLibraryFilter() })

  return { ...query, items: rows<MusicTrackType>(query.data) }
}

export const useNewestReleases = () => {
  const query = useGetMusicReleasesQuery({ orderBy: 'createdAt', order: 'DESC', take: SHELF_TAKE, tracks: true, ...useLibraryFilter() })

  return { ...query, items: rows<MusicReleaseType>(query.data) }
}

export const useReleasesWithFavorites = () => {
  const query = useGetMusicReleasesQuery({
    favorites: true, orderBy: 'favoritedAt', order: 'DESC', take: SHELF_TAKE, tracks: true, artists: true, ...useLibraryFilter(),
  })

  return { ...query, items: rows<MusicReleaseType>(query.data) }
}

export const useNewestArtists = () => {
  const query = useGetMusicArtistsQuery({ orderBy: 'createdAt', order: 'DESC', take: NEWEST_ARTISTS, releases: true, tracks: true, ...useLibraryFilter() })

  return { ...query, items: rows<MusicArtistType>(query.data) }
}
