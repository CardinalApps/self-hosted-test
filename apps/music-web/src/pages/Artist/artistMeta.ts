import { formatBytes } from '@cardinalapps/ui/src/lib/formatting/number'
import { countryName } from '@cardinalapps/ui/src/lib/formatting/country'
import { secondsToMMSS } from '@cardinalapps/ui/src/lib/formatting/time'
import type { MusicArtistType } from '@cardinalapps/ui/src/store/apis/musicArtists'

import type { DiscographyEntry } from './discography'

import type i18n from './i18n.json'

/*
  The artist page's figures as text, for the legacy and branded pages alike. Pure: each takes the
  page's string formatter, which fills `{name}` placeholders in the strings of `i18n.json`.
*/

export type ArtistStringKey = keyof typeof i18n
export type ArtistFormat = (key: ArtistStringKey, values?: Record<string, string | number>) => string

type MetaTrack = { title?: unknown, playCount?: unknown }

export const UNKNOWN = '—'
const MAX_LISTED = 2

/* The key-stat tags name two genres and count the rest, and the count is capped rather than
   true: past five an exact tail says nothing that "a lot" doesn't. */
const TAG_GENRES_NAMED = 2
const TAG_GENRES_COUNTED = 5

// Below this many years apart, releases are just a normal gap between albums
export const GAP_YEARS = 3

/*
  A year a tag could really mean: four digits, and not after next year. Anything else ("3", "0",
  "20077") is a broken tag and reads as unknown, so it neither labels a release nor dates the
  artist's span.
*/
export const plausibleYear = (year: number | null | undefined): number | null => {
  const value = Number(year)
  return Number.isInteger(value) && value >= 1000 && value <= new Date().getFullYear() + 1 ? value : null
}

// Total seconds as "4 hr 3 min" or "48 min"
export const formatRuntime = (seconds: number, fmt: ArtistFormat) => {
  let hours = Math.floor(seconds / 3600)
  let minutes = Math.round((seconds % 3600) / 60)

  if (minutes === 60) {
    hours += 1
    minutes = 0
  }

  return hours
    ? fmt('music-artist.meta.runtime.hours-minutes', { h: hours, m: minutes })
    : fmt('music-artist.meta.runtime.minutes', { m: minutes })
}

export const formatMetaDate = (value: string | null | undefined) => value ? new Date(value).toLocaleDateString() : null

// Joins a list, keeping it to `max` entries with a "+3" tail for the rest
export const summarizeList = (values: string[], max: number, fmt: ArtistFormat) => {
  if (!values.length) {
    return null
  }

  const shown = values.slice(0, max).join(', ')
  const rest = values.length - max

  return rest > 0
    ? `${shown} ${fmt('music-artist.meta.plus-more', { count: rest })}`
    : shown
}

// The first and last plausible years; a broken tag at either end gives way to the releases' own years.
export const activeYears = (summary: MusicArtistType['summary']) => {
  const releaseYears = (summary?.releases ?? []).map((release) => plausibleYear(release.year)).filter((year): year is number => year !== null)
  const first = plausibleYear(summary?.firstYear) ?? (releaseYears.length ? Math.min(...releaseYears) : null)
  const last = plausibleYear(summary?.lastYear) ?? (releaseYears.length ? Math.max(...releaseYears) : null)

  if (!first) {
    return null
  }
  return last && last !== first ? `${first}–${last}` : String(first)
}

export const trackLengthRange = (summary: MusicArtistType['summary']) => {
  const { shortestTrackSeconds: shortest, longestTrackSeconds: longest } = summary ?? {}
  if (!shortest || !longest) {
    return null
  }
  return `${secondsToMMSS(shortest)} – ${secondsToMMSS(longest)}`
}

export const audioQuality = (summary: MusicArtistType['summary'], fmt: ArtistFormat) => {
  const rates = (summary?.sampleRates ?? [])
    .map((rate) => fmt('music-artist.meta.khz', { khz: Math.round(rate / 100) / 10 }))
  const depths = (summary?.bitDepths ?? [])
    .map((depth) => fmt('music-artist.meta.bit-depth', { bits: depth }))
  const parts = [rates.join(', '), depths.join(', ')].filter(Boolean)

  return parts.length ? parts.join(' · ') : null
}

export const mostPlayed = (tracks: MetaTrack[], fmt: ArtistFormat) => {
  const played = tracks.filter((track) => Number(track?.playCount) > 0)

  if (!played.length) {
    return null
  }

  const top = played.reduce((best, track) => Number(track.playCount) > Number(best.playCount) ? track : best)

  return `${top.title} ${fmt('music-artist.meta.times-played', { count: String(top.playCount) })}`
}

export type KeyStat = { kind: 'releases' | 'tracks' | 'genres' | 'size', label: string }

/*
  The four figures worth having before the table is read at all. They are named in the stat
  itself rather than labelled, so they are lifted out of the sections below rather than repeated
  there.
*/
export const keyStats = (summary: MusicArtistType['summary'], fmt: ArtistFormat): KeyStat[] => {
  const genres = (summary?.genres ?? []).map((genre) => genre.name)
  const namedGenres = genres.slice(0, TAG_GENRES_NAMED)
  const otherGenres = Math.min(genres.length - namedGenres.length, TAG_GENRES_COUNTED - TAG_GENRES_NAMED)

  const genreList = otherGenres > 0
    ? [...namedGenres, fmt('music-artist.meta.plus-more', { count: otherGenres })]
    : namedGenres

  const stats: (KeyStat | null)[] = [
    summary?.numReleases ? {
      kind: 'releases',
      label: fmt(summary.numReleases === 1 ? 'music-artist.meta.tag.release' : 'music-artist.meta.tag.releases', { count: summary.numReleases }),
    } : null,
    summary?.numTracks ? {
      kind: 'tracks',
      label: fmt(summary.numTracks === 1 ? 'music-artist.meta.tag.track' : 'music-artist.meta.tag.tracks', { count: summary.numTracks }),
    } : null,
    genreList.length ? { kind: 'genres', label: genreList.join(', ') } : null,
    summary?.bytes ? { kind: 'size', label: formatBytes(summary.bytes) } : null,
  ]

  return stats.filter(Boolean)
}

export type MetaRow = { labelKey: ArtistStringKey, value: string | null }

// What the collection holds and what it is made of.
export const collectionRows = (artist: MusicArtistType | undefined, fmt: ArtistFormat, lang: string): MetaRow[] => {
  const summary = artist?.summary

  return [
    { labelKey: 'music-artist.meta.name', value: artist?.name ?? null },
    { labelKey: 'music-artist.meta.runtime', value: summary?.runtimeSeconds ? formatRuntime(summary.runtimeSeconds, fmt) : null },
    { labelKey: 'music-artist.meta.years', value: activeYears(summary) },
    { labelKey: 'music-artist.meta.labels', value: summarizeList(summary?.labels ?? [], MAX_LISTED, fmt) },
    { labelKey: 'music-artist.meta.track-length', value: trackLengthRange(summary) },
    { labelKey: 'music-artist.meta.sample-rate', value: audioQuality(summary, fmt) },
    { labelKey: 'music-artist.meta.encoders', value: summarizeList(summary?.encoders ?? [], MAX_LISTED, fmt) },
    { labelKey: 'music-artist.meta.media', value: summarizeList(summary?.mediaTypes ?? [], MAX_LISTED, fmt) },
    {
      labelKey: 'music-artist.meta.country',
      value: summarizeList((summary?.countries ?? []).map((code) => countryName(code, lang)), MAX_LISTED, fmt),
    },
  ]
}

// What the current user has done with the artist.
export const listeningRows = (
  artist: MusicArtistType | undefined,
  tracks: MetaTrack[],
  fmt: ArtistFormat,
  formatDate: (value: string | null | undefined) => string | null = formatMetaDate,
): MetaRow[] => {
  const summary = artist?.summary
  const listening = summary?.listening

  return [
    { labelKey: 'music-artist.meta.plays', value: listening ? String(listening.plays) : null },
    {
      labelKey: 'music-artist.meta.heard',
      value: listening && summary?.numTracks
        ? fmt('music-artist.meta.heard-of', { heard: listening.tracksHeard, total: summary.numTracks })
        : null,
    },
    { labelKey: 'music-artist.meta.favorites', value: listening ? String(listening.favorites) : null },
    { labelKey: 'music-artist.meta.most-played', value: mostPlayed(tracks, fmt) },
    { labelKey: 'music-artist.meta.first-played', value: formatDate(listening?.firstPlayedAt) },
    { labelKey: 'music-artist.meta.last-played', value: formatDate(listening?.lastPlayedAt) },
    { labelKey: 'music-artist.meta.added', value: formatDate(artist?.createdAt as string | undefined) },
  ]
}

// A release's runtime on the timeline, shorter than the meta's: "1h 3m", "48m"
export const timelineRuntime = (seconds: number, fmt: ArtistFormat) => {
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.round((seconds % 3600) / 60)

  return hours
    ? fmt('music-artist.timeline.runtime.hours-minutes', { h: hours, m: minutes })
    : fmt('music-artist.timeline.runtime.minutes', { m: minutes })
}

// The release's most common format, and how many others it has
export const formatsLabel = (extensions: string[], fmt: ArtistFormat) => {
  if (!extensions.length) return null
  const rest = extensions.length - 1
  return rest > 0
    ? `${extensions[0].toUpperCase()} ${fmt('music-artist.meta.plus-more', { count: rest })}`
    : extensions[0].toUpperCase()
}

// Tracks, runtime, size and formats of one release, the unknown ones left out.
export const timelineFacts = (entry: DiscographyEntry, fmt: ArtistFormat) => [
  fmt(entry.numTracks === 1 ? 'music-artist.timeline.track' : 'music-artist.timeline.tracks', { count: entry.numTracks }),
  entry.runtimeSeconds ? timelineRuntime(entry.runtimeSeconds, fmt) : null,
  entry.bytes ? formatBytes(entry.bytes) : null,
  formatsLabel(entry.extensions, fmt),
].filter(Boolean)

// Years since the release above it on the timeline (newer), when that is a gap worth marking.
export const timelineGap = (discography: DiscographyEntry[], index: number) => {
  const previous = discography[index - 1]
  const gap = previous?.year && discography[index].year ? previous.year - discography[index].year : 0
  return gap >= GAP_YEARS ? gap : 0
}
