/**
 * The folder is the source of truth for cinema identity, so the identity key
 * has to survive the ways the same title gets written on disk: accents, case,
 * ampersands, punctuation and stray separators.
 *
 * NFKD, strip combining marks, lowercase, `&` to and, non-alphanumerics to a
 * space, collapse, trim.
 */
export function normalize(value: string | null | undefined): string {
  if (!value) {
    return ''
  }

  return value
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * A title with its spacing removed as well, for telling whether two names are
 * the same title: `Dr Dolittle` and `DrDolittle`, `Mr. Bean` and `Mr.Bean`.
 * Never an identity key, which keeps word boundaries.
 */
export function compactTitle(value: string | null | undefined): string {
  return normalize(value).replace(/ /g, '')
}

/**
 * The key two movie files must share to become one Movie. Without a year, two
 * movies with the same title merge, which the name-suspect run log warns about.
 */
export function movieIdentityKey(title: string, year?: number | null): string {
  return `${normalize(title)}|${year ?? ''}`
}

/**
 * Shows use the same key shape as movies.
 */
export function showIdentityKey(title: string, year?: number | null): string {
  return `${normalize(title)}|${year ?? ''}`
}

/**
 * Episodes are keyed within their show, so two shows can both have an S01E01.
 */
export function episodeIdentityKey(showKey: string, season: number, episode: number): string {
  return `${showKey}|${season}|${episode}`
}
