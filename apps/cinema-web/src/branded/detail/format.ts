export { formatTimecode as timecode } from '../../utils/duration'

// `2h 5m`, `2h`, `45m`, as the TV writes a runtime; nothing for none.
export const duration = (seconds?: number | null): string => {
  if (!seconds || seconds <= 0) {
    return ''
  }
  const minutes = Math.round(seconds / 60)
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60

  if (hours && rest) {
    return `${hours}h ${rest}m`
  }

  return hours ? `${hours}h` : `${rest}m`
}

// `S1E2`, or `S1E2-E3` for a file that spans episodes.
export const episodeCode = (season: number | null | undefined, number: number | null | undefined, endNumber?: number | null) => {
  const code = `S${season ?? 0}E${number ?? 0}`

  return endNumber != null && endNumber !== number ? `${code}-E${endNumber}` : code
}

// `Apr 6, 2014`, in the reader's locale. A date without a time is the day it names, wherever the reader is.
export const airDate = (iso?: string | null): string => {
  if (!iso) {
    return ''
  }
  const date = new Date(iso.length === 10 ? `${iso}T00:00:00Z` : iso)

  if (Number.isNaN(date.getTime())) {
    return ''
  }

  return new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' }).format(date)
}

export const joinFacts = (parts: Array<string | number | null | undefined | false>) => (
  parts.filter((part) => part !== null && part !== undefined && part !== false && part !== '').join(' · ')
)

// `behind_the_scenes` → `Behind the scenes`; `other` and no kind say nothing.
export const extraKind = (kind?: string | null) => {
  if (!kind || kind === 'other') {
    return ''
  }
  const words = kind.replace(/_/g, ' ')

  return words[0].toUpperCase() + words.slice(1)
}
