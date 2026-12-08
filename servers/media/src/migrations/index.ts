import { MIGRATIONS as POSTGRES } from './postgres'
import { MIGRATIONS as SQLITE } from './sqlite'

/**
 * The schema history, one tree per database. Every migration exists in both trees under
 * the same name, generated together by `pnpm db:migration generate`.
 */
export const SQLITE_MIGRATIONS = SQLITE
export const POSTGRES_MIGRATIONS = POSTGRES
