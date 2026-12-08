/*
 * The shape of the store that gets persisted to the browser. Bump it by hand whenever a persisted
 * slice changes shape in a way that a cache written by an older bundle cannot satisfy, and register
 * a migration in ../utils/migrateCachedStore for the version being left behind if its contents are
 * worth carrying forward. Without a migration the cache is dropped back to the user's settings.
 */
export const PERSISTED_STORE_SCHEMA_VERSION = 1
