import { RootState } from '..'
import { PERSISTED_STORE_SCHEMA_VERSION } from '../constants/schema'
import { getStorageKey } from './getStorageKey'

/**
 * Caches the store in the browser, stamped with the schema version that wrote it.
 */
export default function setCachedStore(state: RootState): void {
  const envelope = { schemaVersion: PERSISTED_STORE_SCHEMA_VERSION, state }

  localStorage.setItem(getStorageKey(), JSON.stringify(envelope) || '{}')
}
