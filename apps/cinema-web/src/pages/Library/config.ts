import type { CommonOrderParams } from '@cardinalapps/ui/src/store/types/api'

export type LibraryKind = 'movies' | 'tv'

export type SortId = 'title-asc' | 'title-desc' | 'year-desc' | 'year-asc' | 'added-desc' | 'added-asc' | 'newest-episode'

export type Sort = {
  id: SortId,
  orderBy: 'title' | 'year' | 'createdAt' | 'newestEpisodeAt',
  order: CommonOrderParams,
}

export type Watched = 'any' | 'watched' | 'unwatched'
export type View = 'titles' | 'unsorted'

export type Filters = {
  sort: SortId,
  // A genre's id, or `any`.
  genre: string,
  watched: Watched,
  view: View,
  q: string,
}

export type ToolId = 'sort' | 'genre' | 'watched' | 'view' | 'reset'

const BASE_SORTS: Sort[] = [
  { id: 'title-asc', orderBy: 'title', order: 'ASC' },
  { id: 'title-desc', orderBy: 'title', order: 'DESC' },
  { id: 'year-desc', orderBy: 'year', order: 'DESC' },
  { id: 'year-asc', orderBy: 'year', order: 'ASC' },
  { id: 'added-desc', orderBy: 'createdAt', order: 'DESC' },
  { id: 'added-asc', orderBy: 'createdAt', order: 'ASC' },
]

export const SORTS: Record<LibraryKind, Sort[]> = {
  movies: BASE_SORTS,
  tv: [...BASE_SORTS, { id: 'newest-episode', orderBy: 'newestEpisodeAt', order: 'DESC' }],
}

export const TOOLS: Record<LibraryKind, ToolId[]> = {
  movies: ['sort', 'genre', 'watched', 'view', 'reset'],
  tv: ['sort', 'genre', 'reset'],
}

export const PAGE_SIZE = 40

export const DEFAULT_FILTERS: Filters = { sort: 'title-asc', genre: 'any', watched: 'any', view: 'titles', q: '' }

export const isDefault = (f: Filters) => (
  f.sort === DEFAULT_FILTERS.sort && f.genre === 'any' && f.watched === 'any' && f.view === 'titles' && f.q === ''
)

export const sortOf = (kind: LibraryKind, id: string): Sort => SORTS[kind].find((sort) => sort.id === id) ?? SORTS[kind][0]

// The Unsorted view lists files, which have no title, year, genre or watched state to sort or filter by.
export const isDisabled = (id: ToolId, f: Filters) => (
  (f.view === 'unsorted' && (id === 'sort' || id === 'genre' || id === 'watched'))
  || (id === 'reset' && isDefault(f))
)

/*
  The toolbar mirrors the address (`?sort=&genre=&watched=&view=`), so Back and a shared link
  bring the same grid back. `?q=` narrows the grid too, though nothing in the toolbar sets it yet.
  Anything the library doesn't know falls back to the default.
*/
export const filtersFrom = (kind: LibraryKind, params: URLSearchParams): Filters => {
  const watched = params.get('watched')
  return {
    sort: sortOf(kind, params.get('sort') ?? '').id,
    genre: params.get('genre') || 'any',
    watched: kind === 'movies' && (watched === 'watched' || watched === 'unwatched') ? watched : 'any',
    view: kind === 'movies' && params.get('view') === 'unsorted' ? 'unsorted' : 'titles',
    q: params.get('q')?.trim() ?? '',
  }
}

export const paramsFrom = (f: Filters): Record<string, string> => ({
  ...(f.sort !== DEFAULT_FILTERS.sort && { sort: f.sort }),
  ...(f.genre !== 'any' && { genre: f.genre }),
  ...(f.watched !== 'any' && { watched: f.watched }),
  ...(f.view !== 'titles' && { view: f.view }),
  ...(f.q && { q: f.q }),
})
