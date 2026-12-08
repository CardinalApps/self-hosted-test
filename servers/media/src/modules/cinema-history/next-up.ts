/**
 * The pure half of the Next Up shelf: given every episode of one show and which of
 * them the user finished, decide which episode comes next.
 */
export type NextUpCandidate = {
  tvEpisodeId: string
  seasonNumber: number
  number: number
  endNumber?: number | null
  completed: boolean
}

// Season 0 is the specials season, and a Christmas special is rarely what "next" meant
export const SPECIALS_SEASON_NUMBER = 0

// The last episode a file covers, which is the span's end when it holds several
function effectiveEnd(episode: NextUpCandidate): number {
  return Math.max(episode.number, episode.endNumber ?? episode.number)
}

function byAirOrder(a: NextUpCandidate, b: NextUpCandidate): number {
  return a.seasonNumber - b.seasonNumber || a.number - b.number
}

/**
 * Returns the first unfinished episode that airs after the furthest one the user
 * finished, or null when the show has no finished episode or nothing is left.
 */
export function pickNextUpEpisode(episodes: NextUpCandidate[]): NextUpCandidate | null {
  const ordered = episodes
    .filter((episode) => episode.seasonNumber !== SPECIALS_SEASON_NUMBER)
    .sort(byAirOrder)

  let furthestCompletedIndex = -1

  for (let index = 0; index < ordered.length; index++) {
    if (ordered[index].completed) {
      furthestCompletedIndex = index
    }
  }

  if (furthestCompletedIndex === -1) {
    return null
  }

  const furthest = ordered[furthestCompletedIndex]

  for (const episode of ordered.slice(furthestCompletedIndex + 1)) {
    /*
      A file covering S01E05-E06 finishes episode 6 too, so a separate row for an
      episode the span already covered is not what comes next.
    */
    if (episode.seasonNumber === furthest.seasonNumber && episode.number <= effectiveEnd(furthest)) {
      continue
    }

    if (!episode.completed) {
      return episode
    }
  }

  return null
}
