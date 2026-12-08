import { normalize } from './identity-key'
import { isPlausibleYear } from './release-name'

const ARTICLES = new Set(['the', 'a', 'an'])
const LINK_WORDS = new Set([...ARTICLES, 'and', 'of', 'with'])
const REGIONS = new Set(['us', 'usa', 'uk', 'au', 'aus', 'australia', 'nz', 'ca', 'canada', 'ie'])
const NUMBER_WORDS: Record<string, string> = {
  one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10',
}
// `aaf-murdoch.mysteries`, `flhd-mm`: a scene release group glued to the front of a name without spaces
const RELEASE_GROUP_PREFIX = /^[^\s.-]+-(?=\S)/

// The longest run of words one abbreviation or one joined word stands for: `DS9`, `TOS`, `Startrek`
const MAX_RUN = 4

/**
 * True when two names can belong to one show: the same words, a shortened or longer form (`Craig Ferguson` and `The
 * Late Late Show with Craig Ferguson`), articles, years and regions aside (`The.Office.US`), abbreviations (`DS9`,
 * `Dr`, `Lab`), typos and censored words, or a franchise whose seasons are named apart (`Gordon, Gino and Fred Go
 * Greek`). False only when the names clearly point to different shows.
 */
export function namesOneShow(a: string, b: string): boolean {
  const left = variants(a)
  const right = variants(b)

  return left.some((x) => right.some((y) => !x.length || !y.length || sameShowWords(x, y)))
}

function variants(name: string): string[][] {
  const names = [name]
  if (!/\s/.test(name.trim()) && RELEASE_GROUP_PREFIX.test(name)) {
    names.push(name.replace(RELEASE_GROUP_PREFIX, ''))
  }
  return names.map(words)
}

// Lowercase words with possessives joined, number words as digits, and years and trailing regions dropped
function words(name: string): string[] {
  const list = normalize(name.replace(/['’`´ʼ]/g, ''))
    .split(' ')
    .filter((word) => word && !(/^\d{4}$/.test(word) && isPlausibleYear(word)))
    .map((word) => NUMBER_WORDS[word] ?? word)

  while (list.length > 1 && REGIONS.has(list[list.length - 1])) {
    list.pop()
  }
  return list
}

function sameShowWords(a: string[], b: string[]): boolean {
  return within(a, b) || within(b, a) || sameLeadingWords(a, b)
}

// Every word of `short` in order in `long`, which may have more words; an article in `short` may be missing
function within(short: string[], long: string[], i = 0, j = 0): boolean {
  if (i === short.length) {
    return true
  }
  if (ARTICLES.has(short[i]) && within(short, long, i + 1, j)) {
    return true
  }

  for (let k = j; k < long.length; k++) {
    if (sameWord(short[i], long[k]) && within(short, long, i + 1, k + 1)) {
      return true
    }
    for (let run = 2; run <= MAX_RUN && k + run <= long.length; run++) {
      const span = long.slice(k, k + run)
      if (short[i].length >= 2 && (short[i] === span.join('') || short[i] === initials(span))
        && within(short, long, i + 1, k + run)) {
        return true
      }
    }
  }

  return false
}

function initials(span: string[]): string {
  return span.map((word) => /^\d+$/.test(word) ? word : word[0]).join('')
}

// Two names that open with the same three meaningful words are one franchise
function sameLeadingWords(a: string[], b: string[]): boolean {
  const lead = (list: string[]) => list.filter((word) => !LINK_WORDS.has(word)).slice(0, 3)
  const [x, y] = [lead(a), lead(b)]
  return x.length === 3 && y.length === 3 && x.every((word, index) => sameWord(word, y[index]))
}

function sameWord(a: string, b: string): boolean {
  if (a === b) {
    return true
  }

  const [short, long] = a.length <= b.length ? [a, b] : [b, a]

  if (/\d/.test(short)) {
    return false
  }
  if (short.length >= 3 && long.startsWith(short)) {
    return true
  }
  if (short.length <= 3 && short.length >= 2 && short[0] === long[0] && isSubsequence(short, long)) {
    return true
  }
  if (short.length === long.length && [...short].every((char, index) => char === long[index] || char === 'x' || long[index] === 'x')) {
    return true
  }
  return short.length >= 5 && editDistance(short, long) <= (long.length >= 8 ? 2 : 1)
}

function isSubsequence(short: string, long: string): boolean {
  let index = 0
  for (const char of long) {
    if (char === short[index]) {
      index++
    }
  }
  return index === short.length
}

function editDistance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index)

  for (let i = 1; i <= a.length; i++) {
    const current = [i]
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    previous = current
  }

  return previous[b.length]
}
