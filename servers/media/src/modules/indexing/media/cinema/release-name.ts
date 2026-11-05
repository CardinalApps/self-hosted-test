// The first film year, and far enough ahead to cover anything a user can hold
const EARLIEST_YEAR = 1888
const FUTURE_YEARS = 2

// Release tags that are never a title word, in any case: resolution, source, video codec, HDR, audio
const RELEASE_TAG = /^(?:\d{3,4}[pi]|[48]k|blu-?ray|bdrip|brrip|bdremux|remux|web-?dl|web-?rip|hdtv|dvd[59r]?|dvd-?rip|dvdscr|hdrip|sdtv(?:rip)?|pdtv|tvrip|vhsrip|dsr(?:ip)?|mpeg-?2|x26[45]|h\.?26[45]|hevc|xvid|divx|av1|10-?bit|8-?bit|hdr10(?:\+|plus)?|dovi|truehd|atmos|dts(?:-?(?:hd|x|es))?|e?ac-?3|aac\d?(?:\.\d)?|ddp?\d?(?:\.\d)?|flac|lpcm)$/i

// Release tags that are also ordinary words, so they only count in capitals: `WEB`, not Charlotte's `Web`
const RELEASE_TAG_UPPERCASE = /^(?:WEB|UHD|HDR|SDR|HLG|DV|AVC|MA|PROPER|REPACK|LIMITED|INTERNAL|MULTI|NTSC|PAL|AMZN|NF|DSNP|HMAX|ATVP)$/

// Edition words that are rarely a title's last word, so they can claim the weak ones beside them
export const EDITION_WORD = /^(?:extended|uncut|unrated|uncensored|remastered|restored|imax|theatrical|director'?s|collector'?s|criterion)$/i

// Edition words that are only an edition beside a strong one: `Extended Edition`, but `The Final Cut`
export const EDITION_WORD_WEAK = /^(?:edition|cut|version|special|ultimate|final|anniversary|\d+(?:st|nd|rd|th))$/i

// Words that name a set of films rather than one: `The.Mummy.Trilogy.1999.2008`, `Harry Potter … COMPLETE`
const COLLECTION_WORD = /^(?:duology|trilogy|quadrilogy|pentalogy|hexalogy|anthology|complete|collection)$/i

export type ReleaseToken = { text: string, start: number, end: number }

/**
 * True when a four digit number is inside the range the grammar accepts as a
 * release year. Everything outside it (`[2160]`) is a version label.
 */
export function isPlausibleYear(value: string | number): boolean {
  const year = Number(value)
  if (!Number.isInteger(year)) {
    return false
  }
  return year >= EARLIEST_YEAR && year <= new Date().getFullYear() + FUTURE_YEARS
}

/**
 * Splits a name into its words. A name with no spaces and dots or underscores
 * between its words is dotted, and those are its separators; otherwise spaces
 * are. With `mixed`, a spaced name whose dotted words hold a release tag or a
 * year (`Death at a Funeral.2010.1080p`) is split on all three and counts as
 * dotted. Words with no letter or digit (a lone `-`) are dropped.
 */
export function tokenizeRelease(name: string, options: { mixed?: boolean } = {}): { dotted: boolean, tokens: ReleaseToken[] } {
  const mixed = Boolean(options.mixed) && hasDottedReleaseWord(name)
  const dotted = mixed || (!/\s/.test(name) && /[^._][._][^._]/.test(name))
  const tokens = [...name.matchAll(mixed ? /[^\s._]+/g : dotted ? /[^._]+/g : /\S+/g)]
    .map((match) => ({ text: match[0], start: match.index, end: match.index + match[0].length }))
    .filter((token) => /[\p{L}\p{N}]/u.test(token.text))

  return { dotted, tokens }
}

/**
 * True for a spaced name with a dotted word in it that holds a release tag or a
 * year, never for a dotted title word like `Mr.` or `3.5`.
 */
function hasDottedReleaseWord(name: string): boolean {
  if (!/\s/.test(name)) {
    return false
  }

  return name.split(/\s+/).some((word) => {
    const parts = word.split(/[._]+/).filter(Boolean)
    return parts.length > 1 && parts.some((part) => isReleaseTag(part) || (/^\d{4}$/.test(part) && isPlausibleYear(part)))
  })
}

/**
 * True when a word is a release tag, with or without a `-GROUP` suffix or the
 * brackets around a spaced run of tags: `x264-SPARKS`, `(1080p`, `HONE)`.
 */
export function isReleaseTag(token: string): boolean {
  const bare = token.replace(/^[([{]+|[)\]}]+$/g, '')
  const withoutGroup = bare.replace(/-[^-]+$/, '')
  return [bare, withoutGroup].some((value) => RELEASE_TAG.test(value) || RELEASE_TAG_UPPERCASE.test(value))
}

/**
 * True when a trailing bracket is the release group's tag, `[TAoE]` or
 * `[YTS.MX]`, rather than a version label: it follows release tags and holds
 * none of its own. The documented grammars put no release tags before a label,
 * so `Title (Year) [1080p]` and `… [4K HDR]` stay labels.
 */
export function isReleaseGroupTag(bracket: string, before: string): boolean {
  const ownWords = bracket.split(/[\s._]+/)
  return !ownWords.some(isReleaseTag) && tokenizeRelease(before).tokens.some((token) => isReleaseTag(token.text))
}

/**
 * The index of the last plausible bare year before `end`, never the first
 * word, so `1917.2019` and `Blade.Runner.2049.2017` keep their numbers. -1 when
 * there is none.
 */
export function findReleaseYear(tokens: ReleaseToken[], end: number): number {
  for (let index = end - 1; index > 0; index--) {
    const digits = /^[([]?(\d{4})[)\]]?$/.exec(tokens[index].text)
    if (digits && isPlausibleYear(digits[1])) {
      return index
    }
  }
  return -1
}

/**
 * Where a year range ending at `yearIndex` starts, or -1 when the year stands
 * alone. A range is two rising years in a row, either in brackets
 * (`(2001 - 2011)`) or in a name that calls itself a collection
 * (`The.Mummy.Trilogy.1999.2008`); `Wonder.Woman.1984.2020` is a title number
 * and a year.
 */
export function yearRangeStart(tokens: ReleaseToken[], yearIndex: number): number {
  const start = yearIndex - 1

  if (start < 1) {
    return -1
  }

  const first = /^[([]?(\d{4})$/.exec(tokens[start].text)

  if (!first || !isPlausibleYear(first[1]) || Number(first[1]) >= releaseYear(tokens[yearIndex])) {
    return -1
  }

  const bracketed = /^[([]/.test(tokens[start].text) && /[)\]]$/.test(tokens[yearIndex].text)
  return bracketed || isCollectionName(tokens.map((token) => token.text)) ? start : -1
}

/**
 * True when a name's words call it a set of films, `Trilogy` or `Collection`,
 * but not a `Criterion Collection` release of one film.
 */
export function isCollectionName(words: string[]): boolean {
  return words.some((word, index) => COLLECTION_WORD.test(word) && !/^criterion$/i.test(words[index - 1] ?? ''))
}

/**
 * The year a token found by `findReleaseYear` holds.
 */
export function releaseYear(token: ReleaseToken): number {
  return Number(/\d{4}/.exec(token.text)[0])
}

/**
 * Returns where the title ends once the edition words at its end are taken off.
 * A run of weak words alone stays in the title, and the title is never emptied.
 */
export function peelEdition(tokens: ReleaseToken[], end: number): number {
  let start = end
  let strong = false

  while (start > 1) {
    const word = tokens[start - 1].text
    if (EDITION_WORD.test(word)) {
      strong = true
    } else if (!EDITION_WORD_WEAK.test(word)) {
      break
    }
    start--
  }

  return strong ? start : end
}

/**
 * The text of a run of release words: dotted words joined with spaces, or the
 * spaced name as written, without trailing separators.
 */
export function joinReleaseWords(name: string, dotted: boolean, tokens: ReleaseToken[]): string {
  if (!tokens.length) {
    return ''
  }
  if (dotted) {
    return joinDottedWords(withDecimals(name, tokens))
  }
  return name.slice(tokens[0].start, tokens[tokens.length - 1].end).replace(/[\s\-–:,]+$/, '')
}

/**
 * The words of a dotted run, with a single dot between two digits kept as a
 * decimal point: `Gojira-1.0` and `Jackass.3.5` are one word, not two.
 */
function withDecimals(name: string, tokens: ReleaseToken[]): string[] {
  const words: string[] = []

  tokens.forEach((token, index) => {
    const previous = tokens[index - 1]
    const decimal = previous
      && token.start === previous.end + 1
      && name[previous.end] === '.'
      && /\d$/.test(previous.text)
      && /^\d/.test(token.text)

    if (decimal) {
      words[words.length - 1] += `.${token.text}`
    } else {
      words.push(token.text)
    }
  })

  return words
}

/**
 * Joins dotted words with spaces, keeping runs of single letters as an
 * acronym: `A.I.Artificial.Intelligence` reads `A.I. Artificial Intelligence`.
 */
function joinDottedWords(words: string[]): string {
  const parts: string[] = []
  let letters: string[] = []

  const flush = () => {
    if (letters.length > 1) {
      parts.push(`${letters.join('.')}.`)
    } else {
      parts.push(...letters)
    }
    letters = []
  }

  for (const word of words) {
    if (/^\p{L}$/u.test(word)) {
      letters.push(word)
    } else {
      flush()
      parts.push(word)
    }
  }
  flush()

  return parts.join(' ')
}
