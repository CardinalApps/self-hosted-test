import { SelectQueryBuilder } from 'typeorm'

export const SEARCH_MAX_LENGTH = 200

/*
  Not backslash: Postgres reads a backslash in a string literal differently depending on
  standard_conforming_strings. Naming any escape character also switches off Postgres' implicit
  backslash escape, so a backslash in the term is literal on both databases.
*/
const LIKE_ESCAPE = '!'

/*
  SQLite's LOWER() only folds ASCII, so "É" would never match "é". Postgres' LOWER() folds by the
  database's locale, which the official image sets to en_US.utf8. SQLite gets this JS fold
  registered as a function instead (see registerSQLiteFunctions) so both databases agree.
*/
export const SQLITE_FOLD_FUNCTION = 'cardinal_fold_case'

export const foldCase = (value: unknown) => typeof value === 'string' ? value.toLowerCase() : value

// Turns a user's search term into a LIKE pattern that matches it anywhere, with no wildcards of its own
export const containsPattern = (term: string): string => {
  const escaped = term.toLowerCase().replace(/[!%_]/g, (character) => `${LIKE_ESCAPE}${character}`)
  return `%${escaped}%`
}

// Registers the app-defined functions that queries rely on. Passed to better-sqlite3 as prepareDatabase.
export function registerSQLiteFunctions(db: { function: (name: string, options: object, fn: (...args: unknown[]) => unknown) => void }) {
  db.function(SQLITE_FOLD_FUNCTION, { deterministic: true }, foldCase)
}

// Narrows a query to rows whose column contains the term, ignoring case
export function andWhereContains(qb: SelectQueryBuilder<unknown>, column: string, term: string | undefined): void {
  if (!term) {
    return
  }

  const fold = qb.connection.options.type === 'postgres' ? 'LOWER' : SQLITE_FOLD_FUNCTION

  qb.andWhere(`${fold}(${column}) LIKE :searchPattern ESCAPE '${LIKE_ESCAPE}'`, {
    searchPattern: containsPattern(term),
  })
}
