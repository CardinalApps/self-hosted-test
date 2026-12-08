type DiscTrack = {
  discNumber?: number | string | null,
  trackNumber?: number | string | null,
  musicTrackId?: string,
}

/**
 * A release's tracks grouped by disc, each disc in track-number order. The array is indexed by
 * disc number less one, so a missing disc leaves a hole: iterate with `map`/`forEach`, which skip
 * holes, and label a disc `index + 1`.
 */
export const tracksByDisc = <T extends DiscTrack>(tracks: T[] | null | undefined): T[][] => {
  if (!tracks || !Array.isArray(tracks)) {
    return []
  }

  const groupedByDisc: T[][] = []

  for (const track of tracks) {
    const discIndex = (track?.discNumber as number) - 1 || 0
    if (!groupedByDisc[discIndex]) {
      groupedByDisc[discIndex] = []
    }
    groupedByDisc[discIndex].push(track)
  }

  return groupedByDisc.map((disc) => disc.sort((a, b) => (a.trackNumber as number) - (b.trackNumber as number)))
}

/**
 * What playing a track in the list queues: the rest of its disc from that track, then every
 * later disc in full.
 */
export const discQueue = <T extends DiscTrack>(discs: T[][], discIndex: number, trackIndex: number): string[] => [
  ...discs[discIndex].slice(trackIndex),
  ...discs.slice(discIndex + 1).flat(),
].map((track) => track.musicTrackId as string)
