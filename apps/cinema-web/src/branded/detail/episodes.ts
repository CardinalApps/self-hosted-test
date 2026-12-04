import type { TvEpisodeListItem, TvShowDetail } from '@cardinalapps/ui/src/store/types/cinema'

import { episodeCode } from './format'
import { resumes } from './versions'

const SPECIALS = 0

export type Season = {
  number: number,
  // The show's own name for the season, if it has one.
  title?: string,
  // Indices into the show's episode list.
  indices: number[],
}

export type Primary = { index: number, kind: 'resume' | 'up-next' | 'start' }

const isFinished = (episode: TvEpisodeListItem) => episode.progress?.completed === true
const isSpecial = (episode: TvEpisodeListItem) => (episode.seasonNumber ?? SPECIALS) === SPECIALS

/*
  The seasons that have episodes, in the order the server lists them (season, then number), with
  Specials moved last.
*/
export const seasonsOf = (episodes: TvEpisodeListItem[], show?: Pick<TvShowDetail, 'seasons'>): Season[] => {
  const titles = new Map<number, string>()
  for (const season of show?.seasons ?? []) {
    if (season.title) {
      titles.set(season.number, season.title)
    }
  }
  const seasons: Season[] = []
  let specials: Season | null = null

  episodes.forEach((episode, index) => {
    const number = episode.seasonNumber ?? SPECIALS
    let season: Season
    if (number === SPECIALS) {
      specials ??= { number: SPECIALS, title: titles.get(SPECIALS), indices: [] }
      season = specials
    } else {
      const last = seasons[seasons.length - 1]
      if (last?.number === number) {
        season = last
      } else {
        season = { number, title: titles.get(number), indices: [] }
        seasons.push(season)
      }
    }
    season.indices.push(index)
  })

  return specials ? [...seasons, specials] : seasons
}

/*
  The show's one smart button: the furthest episode under way → Resume; else the first unfinished
  after the furthest finished one (a file spanning episodes counts for each, specials skipped) → up
  next; else the first episode that isn't a special → Play.
*/
export const primaryEpisode = (episodes: TvEpisodeListItem[]): Primary | null => {
  if (!episodes.length) {
    return null
  }
  let first = -1
  let underWay = -1
  let furthest = -1

  episodes.forEach((episode, index) => {
    if (isSpecial(episode)) {
      return
    }
    if (first === -1) {
      first = index
    }
    if (resumes(episode.progress)) {
      underWay = index
    }
    if (isFinished(episode)) {
      furthest = index
    }
  })

  if (underWay !== -1) {
    return { index: underWay, kind: 'resume' }
  }
  if (furthest !== -1) {
    const done = episodes[furthest]
    const lastCovered = Math.max(done.number ?? 0, done.endNumber ?? 0)
    for (let index = furthest + 1; index < episodes.length; index++) {
      const episode = episodes[index]
      if (isSpecial(episode)) {
        continue
      }
      const covered = episode.seasonNumber === done.seasonNumber && (episode.number ?? 0) <= lastCovered
      if (!covered && !isFinished(episode)) {
        return { index, kind: 'up-next' }
      }
    }
  }

  return { index: first === -1 ? 0 : first, kind: 'start' }
}

export type RunItem = {
  videoId: string,
  title: string,
  subtitle: string,
  resumeAtSeconds?: number,
}

/*
  A run of episodes from `from` to the end of the show. Specials are left out unless the run
  starts on one; `only` plays just that episode.
*/
export const episodeRun = (episodes: TvEpisodeListItem[], from: number, showTitle: string, only = false): RunItem[] => {
  if (from < 0 || from >= episodes.length) {
    return []
  }
  const startsOnSpecial = isSpecial(episodes[from])
  const items: RunItem[] = []

  for (let index = from; index < episodes.length; index++) {
    const episode = episodes[index]
    const videoId = episode.videos?.[0]?.videoId
    if (videoId && (index === from || startsOnSpecial || !isSpecial(episode))) {
      items.push({
        videoId,
        title: showTitle,
        subtitle: [episodeCode(episode.seasonNumber, episode.number, episode.endNumber), episode.title].filter(Boolean).join(' · '),
        resumeAtSeconds: resumes(episode.progress) ? episode.progress.positionSeconds : undefined,
      })
    }
    if (only) {
      break
    }
  }

  return items
}

/*
  The season picked on an earlier visit, as `[showId, season, upNextSeason]` for the 50 shows seen
  last. A pick holds only while the show's up-next season is what it was when it was made.
*/
const PICKS_KEY = 'cinema:detail:seasons'
const REMEMBERED_SHOWS = 50

type SeasonPick = [string, number, number]

const picks = (): SeasonPick[] => {
  try {
    const value = JSON.parse(localStorage.getItem(PICKS_KEY) ?? '[]')
    return Array.isArray(value) ? value.filter((pick): pick is SeasonPick => Array.isArray(pick) && pick.length === 3) : []
  } catch {
    return []
  }
}

export const rememberedSeason = (showId: string, upNextSeason: number): number | null => {
  const pick = picks().find(([id]) => id === showId)

  return pick && pick[2] === upNextSeason ? pick[1] : null
}

export const rememberSeason = (showId: string, season: number, upNextSeason: number) => {
  const pick: SeasonPick = [showId, season, upNextSeason]
  const next = [pick, ...picks().filter(([id]) => id !== showId)].slice(0, REMEMBERED_SHOWS)
  try {
    localStorage.setItem(PICKS_KEY, JSON.stringify(next))
  } catch {
    // Without storage, the show opens on its up-next season every time.
  }
}
