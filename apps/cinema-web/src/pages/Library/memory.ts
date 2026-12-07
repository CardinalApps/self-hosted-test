import { filtersFrom, paramsFrom } from './config'
import type { Filters, LibraryKind } from './config'

/*
  The filters a library page remembers, kept in the layout store's `toolbarValues` (persisted with
  the rest of the store, as the legacy toolbar kept them) as the address parameters they stand for.
  The address stays what decides the grid: the memory only fills in an address that has no filters
  when the page is opened by the nav or a link, and the page writes that address back.
*/

export type Memory = Record<string, string>

// The parameters the toolbar sets. `?q=` isn't one: it is never remembered and never stands in for a filter.
const FILTER_KEYS = ['sort', 'genre', 'watched', 'view']

// The store is one per browser, so the memory is kept per server and account, as well as per library.
export const memoryName = (kind: LibraryKind, server: string, user: string) => `cinema-library:${kind}@${server}:${user}`

export const hasFilters = (params: URLSearchParams) => FILTER_KEYS.some((key) => params.has(key))

// Back and Forward (`popped`) show the address as it was, so only a fresh visit starts from the memory.
export const startsFromMemory = (params: URLSearchParams, popped: boolean) => !popped && !hasFilters(params)

export const memoryOf = (filters: Filters): Memory => paramsFrom({ ...filters, q: '' })

export const sameMemory = (a: Record<string, unknown> | undefined, b: Memory) => {
  const before = Object.entries(a ?? {})
  return before.length === Object.keys(b).length && before.every(([key, value]) => b[key] === value)
}

/*
  What the server says still exists: its genres' ids and how many unsorted files it has. Undefined
  until it answers, null when it couldn't.
*/
export type Known = { genres: string[] | null | undefined, unsorted: number | null | undefined }

/*
  The filters a fresh visit starts from: what was remembered, as far as this library knows it, with
  a genre the server no longer has and an Unsorted view with nothing in it let go, so the page never
  opens empty for a reason it can't show. Undefined while one of those can't be checked yet. A
  server that couldn't answer keeps the memory: the grid then says why it is empty, with Reset.
*/
export const startFrom = (kind: LibraryKind, stored: Record<string, unknown> | undefined, known: Known): Memory | undefined => {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(stored ?? {})) {
    if (FILTER_KEYS.includes(key) && typeof value === 'string') params.set(key, value)
  }
  const filters = filtersFrom(kind, params)

  if (filters.genre !== 'any') {
    if (known.genres === undefined) return undefined
    if (known.genres && !known.genres.includes(filters.genre)) filters.genre = 'any'
  }
  if (filters.view === 'unsorted') {
    if (known.unsorted === undefined) return undefined
    if (known.unsorted === 0) filters.view = 'titles'
  }

  return memoryOf(filters)
}
