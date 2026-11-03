import * as fs from 'fs'
import * as path from 'path'

import { CinemaVideoRole } from '../../../cinema/enums'
import { CinemaIds, MovieResolution } from './types'
import { isPlausibleYear } from './release-name'
import { parseXmlDocument, XmlElement } from './nfo-xml'
import { VIDEO_FILE_EXTENSIONS } from './cinema-file-extensions'

/**
 * What a movie NFO says about the movie. A Kodi NFO can carry any of it; a URL
 * NFO only the provider id and, sometimes, a plot.
 */
export type MovieNfo = {
  format: 'kodi' | 'url',
  title?: string,
  originalTitle?: string,
  year?: number,
  releaseDate?: string,
  overview?: string,
  tagline?: string,
  contentRating?: string,
  studio?: string,
  ids: CinemaIds,
}

// A Kodi NFO with a full cast list is tens of kilobytes; anything near this is not an NFO
export const NFO_MAX_BYTES = 1024 * 1024

const MAX_TEXT_LENGTH = 20000

// The whole first line, nothing else on it
const PROVIDER_URLS: { provider: keyof CinemaIds, pattern: RegExp }[] = [
  { provider: 'imdb', pattern: /^(?:https?:\/\/)?(?:www\.|m\.)?imdb\.com\/title\/(tt\d{5,})\/?(?:[?#]\S*)?$/i },
  { provider: 'tmdb', pattern: /^(?:https?:\/\/)?(?:www\.)?themoviedb\.org\/movie\/(\d+)(?:-[^/\s?#]*)?\/?(?:[?#]\S*)?$/i },
  { provider: 'tvdb', pattern: /^(?:https?:\/\/)?(?:www\.)?thetvdb\.com\/(?:\S*[?&]id=(\d+)(?:&\S*)?|dereferrer\/(?:series|movie)\/(\d+)\/?)$/i },
]

const ID_FORMATS: Record<keyof CinemaIds, RegExp> = {
  imdb: /^tt\d{5,}$/,
  tmdb: /^\d+$/,
  tvdb: /^\d+$/,
}

// `Source......... BluRay`, `RUNTiME.....: 2h`, `Directors : Roland Emmerich`, `Size: 4611M`, but not `Wait... what`
const KEY_VALUE_LINE = /^\s*[^\s:.][^:]{0,29}?(?:\.{4,}\s*:?|\.{2,}\s*:|\s+:|:)\s*\S/u

// Letters, digits, spacing and the punctuation prose is written with; anything else is art or tables
const PROSE_CHARACTER = /[\p{L}\p{N}\p{Zs}\s.,;:'"!?()\-–—‘’“”…&/%$€£]/u

/**
 * Decodes an NFO's bytes: UTF-8 or UTF-16 by their byte order mark, otherwise
 * UTF-8 when the bytes are valid UTF-8 and Latin-1 when they are not. Line
 * ends are normalized to `\n`.
 */
export function decodeNfo(bytes: Buffer): string {
  let text: string

  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    text = bytes.subarray(3).toString('utf8')
  } else if (bytes[0] === 0xff && bytes[1] === 0xfe) {
    text = bytes.subarray(2).toString('utf16le')
  } else if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    const swapped = Buffer.from(bytes.subarray(2, 2 + ((bytes.length - 2) & ~1)))
    text = swapped.swap16().toString('utf16le')
  } else {
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    } catch {
      text = bytes.toString('latin1')
    }
  }

  return text.replace(/\r\n?/g, '\n')
}

/**
 * Reads a movie NFO: a Kodi `<movie>` document, or a URL NFO whose first line
 * is an IMDb, TMDB or TVDB address. Anything else, such as the release info a
 * scene release ships as its NFO, is null.
 */
export function parseMovieNfo(text: string): MovieNfo | null {
  const content = (text ?? '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  const trimmed = content.trimStart()

  if (trimmed.startsWith('<')) {
    const document = parseXmlDocument(trimmed)
    return document?.root.name === 'movie' ? fromKodiMovie(document.root, document.rest) : null
  }

  return fromUrlNfo(trimmed)
}

/**
 * The NFO file names that can describe a movie file, in the order they are
 * tried: the file's own `<stem>.nfo`, then, in the movie's own folder,
 * `movie.nfo` and the NFOs of the other videos beside it, which are versions of
 * the same movie. An extra passes no stem and gets its movie's.
 */
export function movieNfoCandidates(entries: string[], fileStem: string | null, inMovieFolder: boolean): string[] {
  const nfos = entries.filter((entry) => path.extname(entry).toLowerCase() === '.nfo')
  const named = (stem: string) => nfos.find((entry) => stemOf(entry).toLowerCase() === stem.toLowerCase())
  const candidates = [fileStem === null ? undefined : named(fileStem)]

  if (inMovieFolder) {
    candidates.push(named('movie'))

    const videos = entries
      .filter((entry) => VIDEO_FILE_EXTENSIONS.has(path.extname(entry).slice(1).toLowerCase()))
      .sort()

    for (const video of videos) {
      candidates.push(named(stemOf(video)))
    }
  }

  return [...new Set(candidates.filter(Boolean))]
}

/**
 * Finds and reads the NFO that describes a movie file. Never throws: a folder
 * or file that cannot be read, a file over the size cap and a file that is not
 * a movie NFO are all no NFO.
 */
export async function findMovieNfo(
  folder: string,
  fileStem: string | null,
  inMovieFolder: boolean,
): Promise<{ fileName: string, nfo: MovieNfo } | null> {
  let entries: string[]

  try {
    const found = await fs.promises.readdir(folder, { withFileTypes: true })
    entries = found.filter((entry) => entry.isFile()).map((entry) => entry.name)
  } catch {
    return null
  }

  for (const fileName of movieNfoCandidates(entries, fileStem, inMovieFolder)) {
    try {
      const absolutePath = path.join(folder, fileName)
      const stats = await fs.promises.stat(absolutePath)

      if (stats.size > NFO_MAX_BYTES) {
        continue
      }

      const nfo = parseMovieNfo(decodeNfo(await fs.promises.readFile(absolutePath)))

      if (nfo) {
        return { fileName, nfo }
      }
    } catch {
      continue
    }
  }

  return null
}

/**
 * The NFO of the movie one resolved video file belongs to. A feature reads its
 * own folder; an extra reads its movie's folder; an unsorted file has no movie.
 */
export async function findMovieNfoFor(
  absolutePath: string,
  resolution: MovieResolution,
): Promise<{ fileName: string, nfo: MovieNfo } | null> {
  if (resolution.role === CinemaVideoRole.EXTRA) {
    return resolution.movieFolder ? findMovieNfo(resolution.movieFolder, null, true) : null
  }

  if (resolution.role !== CinemaVideoRole.FEATURE) {
    return null
  }

  const folder = path.dirname(absolutePath)
  return findMovieNfo(folder, stemOf(absolutePath), resolution.movieFolder === folder)
}

function fromKodiMovie(movie: XmlElement, rest: string): MovieNfo {
  const text = (name: string) => movie.children
    .filter((child) => child.name.toLowerCase() === name)
    .map((child) => cleanText(child.text))
    .find(Boolean)

  const releaseDate = [text('premiered'), text('releasedate')].find((value) => /^\d{4}-\d{2}-\d{2}$/.test(value ?? ''))
  const year = [text('year'), releaseDate?.slice(0, 4)].find((value) => /^\d{4}$/.test(value ?? '') && isPlausibleYear(value))

  const ids: CinemaIds = {}

  for (const child of movie.children) {
    const name = child.name.toLowerCase()
    const value = cleanText(child.text)

    if (name === 'uniqueid') {
      setId(ids, (child.attributes.type ?? '').toLowerCase(), value)
    } else if (name === 'imdbid' || name === 'tmdbid' || name === 'tvdbid') {
      setId(ids, name.slice(0, 4), value)
    } else if (name === 'id' && ID_FORMATS.imdb.test(value ?? '')) {
      setId(ids, 'imdb', value)
    }
  }

  const trailing = rest.trim().split('\n')[0]?.trim()
  for (const [provider, id] of Object.entries(providerUrl(trailing ?? ''))) {
    setId(ids, provider, id)
  }

  const nfo: MovieNfo = {
    format: 'kodi',
    title: text('title'),
    originalTitle: text('originaltitle'),
    year: year ? Number(year) : undefined,
    releaseDate,
    overview: cleanText(longText(movie, 'plot') ?? longText(movie, 'outline')),
    tagline: text('tagline'),
    contentRating: contentRating(text('mpaa')),
    studio: text('studio'),
    ids,
  }

  return withoutEmpty(nfo)
}

function fromUrlNfo(content: string): MovieNfo | null {
  const lines = content.split('\n')
  const first = lines.findIndex((line) => line.trim())

  if (first === -1) {
    return null
  }

  const ids = providerUrl(lines[first].trim())

  if (!Object.keys(ids).length) {
    return null
  }

  const paragraphs = lines.slice(first + 1).join('\n').split(/\n\s*\n/).map((paragraph) => paragraph.trim()).filter(Boolean)
  const prose: string[] = []

  for (const paragraph of paragraphs) {
    if (!isProse(paragraph)) {
      break
    }
    prose.push(paragraph.split('\n').map((line) => line.trim()).join(' '))
  }

  return withoutEmpty({ format: 'url', overview: cleanText(prose.join('\n\n')), ids })
}

/**
 * The ids a line that is nothing but a provider URL names.
 */
function providerUrl(line: string): CinemaIds {
  for (const { provider, pattern } of PROVIDER_URLS) {
    const match = pattern.exec(line)
    if (match) {
      return { [provider]: match[1] ?? match[2] }
    }
  }
  return {}
}

/**
 * True for a paragraph of plain sentences: no `Key: value` table rows, no
 * links, no ASCII art, a handful of words and a sentence's ending.
 */
function isProse(paragraph: string): boolean {
  const lines = paragraph.split('\n')
  const characters = [...paragraph]
  const unusual = characters.filter((char) => !PROSE_CHARACTER.test(char)).length

  return lines.every((line) => !KEY_VALUE_LINE.test(line))
    && !/https?:\/\/|www\./i.test(paragraph)
    && !/([^\p{L}\p{N}\s])\1{3,}/u.test(paragraph)
    && unusual <= characters.length * 0.02
    && paragraph.split(/\s+/).length >= 5
    && /[.!?…"'”’)]$/.test(paragraph)
}

function setId(ids: CinemaIds, provider: string, value: string | undefined): void {
  const format = ID_FORMATS[provider as keyof CinemaIds]

  if (format && value && format.test(value) && !ids[provider as keyof CinemaIds]) {
    ids[provider as keyof CinemaIds] = value
  }
}

/**
 * A plot keeps its paragraphs; every other field is one line.
 */
function longText(movie: XmlElement, name: string): string | undefined {
  const element = movie.children.find((child) => child.name.toLowerCase() === name && child.text.trim())
  return element?.text.split(/\n\s*\n/).map((paragraph) => paragraph.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n\n')
}

function cleanText(value: string | undefined): string | undefined {
  if (!value) {
    return undefined
  }

  // eslint-disable-next-line no-control-regex -- control characters are exactly what is being removed
  const cleaned = value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
  const text = (cleaned.includes('\n\n') ? cleaned : cleaned.replace(/\s+/g, ' ')).trim()

  return text ? text.slice(0, MAX_TEXT_LENGTH) : undefined
}

/**
 * `Rated PG-13` and tinyMediaManager's `US:PG-13 / US:Rated PG-13` are both `PG-13`.
 */
function contentRating(value: string | undefined): string | undefined {
  const first = value?.split(' / ')[0].replace(/^[A-Z]{2}:/, '').replace(/^Rated\s+/i, '').trim()
  // The text an old NFO template leaves in the element when nobody filled it in
  return first && !/^mpaa certification$/i.test(first) ? first : undefined
}

function stemOf(fileName: string): string {
  return path.basename(fileName, path.extname(fileName))
}

function withoutEmpty(nfo: MovieNfo): MovieNfo {
  return Object.fromEntries(Object.entries(nfo).filter(([, value]) => value !== undefined)) as MovieNfo
}
