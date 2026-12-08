import { PERSISTED_STORE_SCHEMA_VERSION } from '../constants/schema'
import type { CachedStore, CachedStoreState } from './getCachedStore'

export type StoreMigration = (state: CachedStoreState) => CachedStoreState

/*
 * Keyed by the schema version the migration upgrades from. Register one next to every bump of
 * PERSISTED_STORE_SCHEMA_VERSION whose cached contents are worth keeping; a version with no
 * migration simply loses everything but the settings, which is a boot the user barely notices.
 */
export const migrations: Record<number, StoreMigration> = {}

const isPlainObject = (value: unknown): value is Record<string, unknown> => (
  !!value && typeof value === 'object' && !Array.isArray(value)
)

/*
 * The settings are the one slice worth rescuing from a cache of an unknown vintage: they are the
 * user's own choices, they are a flat bag of values rather than a shape the reducers walk, and the
 * theme among them decides what the very first paint looks like.
 */
const salvage = (state: CachedStoreState): CachedStoreState => {
  const settings = state?.settings

  if (isPlainObject(settings) && isPlainObject(settings.current)) {
    return { settings: { current: settings.current } }
  }

  return {}
}

/**
 * Brings a cached store up to the current schema version, or reduces it to the parts that survive.
 */
export default function migrateCachedStore(
  cached: CachedStore,
  targetVersion: number = PERSISTED_STORE_SCHEMA_VERSION,
): CachedStoreState {
  if (cached.schemaVersion === targetVersion) {
    return cached.state
  }

  let version = cached.schemaVersion
  let state = cached.state

  while (typeof version === 'number' && version < targetVersion && migrations[version]) {
    state = migrations[version](state)
    version += 1
  }

  return version === targetVersion ? state : salvage(cached.state)
}
