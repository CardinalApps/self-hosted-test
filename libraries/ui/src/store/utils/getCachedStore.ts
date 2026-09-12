import { RootState } from '..'
import { getStorageKey } from './getStorageKey'

/*
 * Nothing in a cache can be trusted to still match RootState - it was written by whichever bundle
 * the tab last ran, which may be several deploys old.
 */
export type CachedStoreState = Partial<Record<keyof RootState, unknown>>

export type CachedStore = {
  // null when the cache was written before the store carried a schema version
  schemaVersion: number | null,
  state: CachedStoreState,
}

/**
 * Returns the cached store from the browser's storage, with the schema version it was written under.
 */
export default function getCachedStore(): CachedStore {
  const empty: CachedStore = { schemaVersion: null, state: {} }
  let savedStoreString: string | null = null

  try {
    savedStoreString = localStorage.getItem(getStorageKey())
  } catch (e) {
    console.error(e?.message)
  }

  if (!savedStoreString) {
    return empty
  }

  let parsed: unknown

  try {
    parsed = JSON.parse(savedStoreString)
  } catch (error) {
    console.warn('The saved store was not valid. Initializing with a new store.')
    return empty
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return empty
  }

  const envelope = parsed as { schemaVersion?: unknown, state?: unknown }

  if (typeof envelope.schemaVersion === 'number' && envelope.state && typeof envelope.state === 'object') {
    return { schemaVersion: envelope.schemaVersion, state: envelope.state as CachedStoreState }
  }

  // A bundle from before versioning wrote the state at the top level
  return { schemaVersion: null, state: parsed as CachedStoreState }
}
