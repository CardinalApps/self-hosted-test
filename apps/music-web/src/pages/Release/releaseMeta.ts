import type { MusicReleaseType } from '@cardinalapps/ui/src/store/apis/musicReleases'

export type TrackMetaValue = string | number | boolean

type MetaTrack = MusicReleaseType['tracks'][number]

/**
 * Every track metadata value tallied by key, so a field can show the release-wide consensus.
 */
export const trackMetaTallies = (tracks: MetaTrack[] | null | undefined) => {
  const tallies = new Map<string, Map<TrackMetaValue, number>>()

  for (const track of tracks || []) {
    const rows = (track.metadata || []) as Array<{ metaKey: string, metaValue: unknown }>
    for (const { metaKey, metaValue } of rows) {
      if (metaValue === null || metaValue === '' || ['string', 'number', 'boolean'].indexOf(typeof metaValue) === -1) {
        continue
      }
      if (!tallies.has(metaKey)) {
        tallies.set(metaKey, new Map())
      }
      const values = tallies.get(metaKey)
      values.set(metaValue as TrackMetaValue, (values.get(metaValue as TrackMetaValue) || 0) + 1)
    }
  }

  return tallies
}

// The most common value of a track metadata key across the release.
export const consensus = (tallies: Map<string, Map<TrackMetaValue, number>>, key: string): TrackMetaValue | null => {
  const values = tallies.get(key)
  if (!values?.size) {
    return null
  }
  return Array.from(values.entries()).sort((a, b) => b[1] - a[1])[0][0]
}

export const countDiscs = (tracks: MetaTrack[] | null | undefined) => {
  const discs = tracks?.map((track) => Number(track.discNumber) || 1) || []
  return new Set(discs).size
}

export const runtimeSeconds = (tracks: MetaTrack[] | null | undefined) => (
  (tracks || []).reduce((sum, track) => sum + (Number(track.duration) || 0), 0)
)

// Total seconds as whole hours and minutes, 60 minutes rounding up to the next hour.
export const runtimeParts = (seconds: number) => {
  let hours = Math.floor(seconds / 3600)
  let minutes = Math.round((seconds % 3600) / 60)
  if (minutes === 60) {
    hours += 1
    minutes = 0
  }
  return { hours, minutes }
}

export type ReleaseQuality = { codec: string, lossless: boolean, kbps: number | null }

// The codec, and whether it is lossless or else its average bitrate.
export const releaseQuality = (tracks: MetaTrack[] | null | undefined, tallies: Map<string, Map<TrackMetaValue, number>>): ReleaseQuality | null => {
  const codec = consensus(tallies, 'codec')
  if (!codec) {
    return null
  }
  if (consensus(tallies, 'lossless') === true) {
    return { codec: String(codec), lossless: true, kbps: null }
  }
  const bitrates = (tracks || []).map((track) => Number(track.bitrate)).filter(Boolean)
  if (!bitrates.length) {
    return { codec: String(codec), lossless: false, kbps: null }
  }
  const kbps = Math.round(bitrates.reduce((sum, rate) => sum + rate, 0) / bitrates.length / 1000)
  return { codec: String(codec), lossless: false, kbps }
}

/**
 * The facts the release page shows beside its tracks, from the release and its tracks' metadata.
 */
export const releaseFacts = (release: MusicReleaseType | null | undefined) => {
  const tracks = release?.tracks
  const tallies = trackMetaTallies(tracks)

  return {
    year: consensus(tallies, 'year') || consensus(tallies, 'releaseYear') || consensus(tallies, 'originalyear'),
    label: consensus(tallies, 'label'),
    country: consensus(tallies, 'releasecountry'),
    releaseType: release?.releaseType as string | undefined,
    tracks: tracks?.length ?? 0,
    discs: countDiscs(tracks),
    runtimeSeconds: runtimeSeconds(tracks),
    quality: releaseQuality(tracks, tallies),
    addedAt: release?.createdAt ? new Date(release.createdAt as string) : null,
  }
}
