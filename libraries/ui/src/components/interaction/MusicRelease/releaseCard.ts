import type { ReleaseCoverSize } from '../../../hooks/useReleaseCover'

type NumberedTrack = { musicTrackId?: string, trackNumber?: number }

// A release's tracks in track-number order, as its cover's play button queues them.
export const orderReleaseTracks = <T extends NumberedTrack>(tracks: T[]): T[] => (
  [...tracks].sort((a, b) => (Number(a?.trackNumber) > Number(b?.trackNumber) ? 1 : -1))
)

export const releaseCardPlayIds = (tracks: NumberedTrack[]): string[] => (
  orderReleaseTracks(tracks).map((track) => track.musicTrackId).filter((id): id is string => !!id)
)

export const releaseCoverSize = (px: number): ReleaseCoverSize => (px > 160 ? 'medium_nocrop' : 'small_nocrop')
