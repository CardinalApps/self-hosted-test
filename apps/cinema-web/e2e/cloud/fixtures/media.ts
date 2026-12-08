import type {
  CinemaArtwork,
  CinemaCounts,
  CinemaGenre,
  CinemaGenreWithCounts,
  CinemaHistoryEntry,
  CinemaNextUpEntry,
  CinemaUnsortedVideo,
  CinemaVersion,
  CinemaVideoContext,
  CinemaVideoDetail,
  MovieDetail,
  MovieListItem,
  RecentlyAddedTvItem,
  TvEpisodeDetail,
  TvEpisodeListItem,
  TvSeason,
  TvShowDetail,
  TvShowListItem,
} from '../../../../../libraries/ui/src/store/types/cinema'

/*
  A small Media Server library for the cloud journeys: eight movies, three shows (one with two
  seasons and specials), a history with two viewings in progress, and next-up rows. Shapes follow
  libraries/ui/src/store/types/cinema.ts, which mirrors the server. Ids are readable so a failing
  assertion says what it was looking for; the app treats them as opaque.

  The expected Continue Watching order (newest first, next-up dropped for a show already in
  progress) is CW_KEYS.
*/

// Owners whose artwork answers 404, so their cards fall back to a title card
export const NO_ART = new Set(['mv-elephants', 'mv-long', 'sh-orbit'])

const genres: CinemaGenre[] = [
  { cinemaGenreId: 'g-animation', name: 'Animation' },
  { cinemaGenreId: 'g-drama', name: 'Drama' },
  { cinemaGenreId: 'g-fantasy', name: 'Fantasy' },
  { cinemaGenreId: 'g-scifi', name: 'Science fiction' },
]

const genre = (id: string) => genres.find((each) => each.cinemaGenreId === id) as CinemaGenre

const artworkRows = (ownerType: CinemaArtwork['ownerType'], ownerId: string, kinds: CinemaArtwork['kind'][]): CinemaArtwork[] => (
  NO_ART.has(ownerId) ? [] : kinds.map((kind) => ({
    artworkId: `art-${ownerId}-${kind}`,
    ownerType,
    ownerId,
    kind,
    size: 'small_nocrop',
    relativeSrc: `${ownerId}/${kind}.jpg`,
    source: 'sidecar',
  }))
)

// Every video is the same 30 second clip (fixtures/clip.webm); durations below are what the pages show
const part = (videoId: string, durationSeconds: number, extra: Partial<CinemaVideoDetail> = {}): CinemaVideoDetail => ({
  cinemaVideoId: `cv-${videoId}`,
  videoId,
  role: 'feature',
  fileName: `${videoId}.webm`,
  video: {
    videoId,
    container: 'webm',
    durationSeconds,
    width: 160,
    height: 90,
    videoCodec: 'vp8',
    streams: [
      { streamIndex: 0, kind: 'video', codec: 'vp8', isDefault: true, isForced: false, isHearingImpaired: false, width: 160, height: 90 },
      { streamIndex: 1, kind: 'audio', codec: 'opus', language: 'en', isDefault: true, isForced: false, isHearingImpaired: false, channels: 2 },
    ],
    chapters: [
      { chapterIndex: 0, startMs: 0, endMs: 10_000, title: 'Opening' },
      { chapterIndex: 1, startMs: 10_000, endMs: 30_000, title: 'The rest' },
    ],
    file: { fileId: `f-${videoId}`, relativePath: `${videoId}.webm`, extension: 'webm', mimeType: 'video/webm', size: 8548 },
  },
  subtitles: [{ file: `${videoId}.en.srt`, language: 'en', isForced: false, isHearingImpaired: false, format: 'srt', isConvertible: true }],
  ...extra,
})

const version = (key: string, parts: CinemaVideoDetail[], extra: Partial<CinemaVersion> = {}): CinemaVersion => ({
  key,
  durationSeconds: parts.reduce((sum, each) => sum + (each.video.durationSeconds ?? 0), 0),
  parts,
  ...extra,
})

type MovieSeed = {
  id: string,
  title: string,
  year: number,
  runtime: number,
  genres: string[],
  createdAt: string,
  watched?: boolean,
  overview?: string,
  tagline?: string,
}

const movieSeeds: MovieSeed[] = [
  { id: 'mv-sintel', title: 'Sintel', year: 2010, runtime: 888, genres: ['g-animation', 'g-fantasy'], createdAt: '2026-11-30T12:00:00.000Z', tagline: 'A lonely journey.', overview: 'A girl searches for the baby dragon she raised.' },
  { id: 'mv-bbb', title: 'Big Buck Bunny', year: 2008, runtime: 596, genres: ['g-animation'], createdAt: '2026-11-20T12:00:00.000Z', watched: true },
  { id: 'mv-tears', title: 'Tears of Steel', year: 2012, runtime: 734, genres: ['g-scifi'], createdAt: '2026-12-02T12:00:00.000Z' },
  { id: 'mv-elephants', title: 'Elephants Dream', year: 2006, runtime: 654, genres: ['g-scifi'], createdAt: '2026-11-10T12:00:00.000Z' },
  { id: 'mv-spring', title: 'Spring', year: 2019, runtime: 464, genres: ['g-fantasy', 'g-animation'], createdAt: '2026-12-01T12:00:00.000Z' },
  { id: 'mv-cosmos', title: 'Cosmos Laundromat: First Cycle', year: 2015, runtime: 730, genres: ['g-drama'], createdAt: '2026-11-25T12:00:00.000Z' },
  { id: 'mv-agent', title: 'Agent 327: Operation Barbershop', year: 2017, runtime: 231, genres: ['g-animation'], createdAt: '2026-11-15T12:00:00.000Z' },
  {
    id: 'mv-long',
    title: 'The Extraordinarily Long-Winded Tale of a Projectionist Who Never Quite Finished Threading the Reel',
    year: 2024,
    runtime: 5400,
    genres: ['g-drama'],
    createdAt: '2026-11-05T12:00:00.000Z',
  },
]

type ShowSeed = {
  id: string,
  title: string,
  year: number,
  network: string,
  genres: string[],
  createdAt: string,
  // season number → episode titles, in order
  seasons: Record<number, string[]>,
  seasonTitles?: Record<number, string>,
}

const showSeeds: ShowSeed[] = [
  {
    id: 'sh-stickman',
    title: 'The Stickman Chronicles',
    year: 2024,
    network: 'Cardinal Studios',
    genres: ['g-animation', 'g-drama'],
    createdAt: '2026-11-01T12:00:00.000Z',
    seasons: { 1: ['The Line', 'The Circle', 'The Square'], 2: ['Return', 'Rivals', 'Reunion'], 0: ['Holiday Special'] },
    seasonTitles: { 0: 'Specials' },
  },
  {
    id: 'sh-lighthouse',
    title: 'Lighthouse Keepers',
    year: 2025,
    network: 'Harbour TV',
    genres: ['g-drama'],
    createdAt: '2026-11-12T12:00:00.000Z',
    seasons: { 1: ['Arrival', 'Fog', 'The Lamp', 'Storm'] },
  },
  {
    id: 'sh-orbit',
    title: 'Orbit',
    year: 2026,
    network: 'Open Sky',
    genres: ['g-scifi'],
    createdAt: '2026-12-02T18:00:00.000Z',
    seasons: { 1: ['Launch', 'Drift'] },
  },
]

export const EPISODE_RUNTIME = 1320

// Episode progress for the viewer: completed or a position in seconds
const episodeProgress: Record<string, { positionSeconds: number, completed: boolean, updatedAt: string }> = {
  'ep-sh-stickman-1-1': { positionSeconds: EPISODE_RUNTIME, completed: true, updatedAt: '2026-12-01T20:00:00.000Z' },
  'ep-sh-stickman-1-2': { positionSeconds: 600, completed: false, updatedAt: '2026-12-02T21:00:00.000Z' },
  'ep-sh-lighthouse-1-1': { positionSeconds: EPISODE_RUNTIME, completed: true, updatedAt: '2026-12-02T09:00:00.000Z' },
  'ep-sh-lighthouse-1-2': { positionSeconds: EPISODE_RUNTIME, completed: true, updatedAt: '2026-12-03T10:00:00.000Z' },
}

const movieProgress: Record<string, { positionSeconds: number, completed: boolean, updatedAt: string }> = {
  'mv-sintel': { positionSeconds: 322, completed: false, updatedAt: '2026-12-03T20:00:00.000Z' },
  'mv-bbb': { positionSeconds: 596, completed: true, updatedAt: '2026-11-28T19:00:00.000Z' },
}

export const movieVideoId = (movieId: string, partNumber = 1) => `vid-${movieId}-${partNumber}`
export const episodeId = (showId: string, season: number, number: number) => `ep-${showId}-${season}-${number}`
export const episodeVideoId = (id: string) => `vid-${id}`

export type MediaFixture = ReturnType<typeof createMedia>

export type MediaLibrary = { id: number, libraryId: string, name: string, paths: string[], mediaTypes?: string[] }

export const MAIN_LIBRARY = 'lib-main'
export const KIDS_LIBRARY = 'lib-kids'
// What the kids' library holds when `twoLibraries` splits the fixture
export const KIDS_MOVIES = ['mv-bbb', 'mv-spring', 'mv-agent']
export const KIDS_SHOWS = ['sh-stickman']

/* A fresh, mutable copy per test: history deletes and progress writes change it. */
export const createMedia = () => {
  const movies: MovieDetail[] = movieSeeds.map((seed) => {
    const progress = movieProgress[seed.id]
    const main = version(`${seed.id}-v1`, [part(movieVideoId(seed.id), seed.runtime)])
    const versions = seed.id === 'mv-sintel'
      ? [main, version(`${seed.id}-v2`, [part(movieVideoId(seed.id, 2), seed.runtime + 60, { edition: "Director's Cut", versionLabel: '4K' })], { edition: "Director's Cut", versionLabel: '4K' })]
      : [main]

    return {
      movieId: seed.id,
      title: seed.title,
      sortTitle: seed.title.toLowerCase(),
      year: seed.year,
      overview: seed.overview ?? `${seed.title}, an open movie.`,
      tagline: seed.tagline,
      contentRating: 'PG',
      runtimeSeconds: seed.runtime,
      studio: 'Blender Studio',
      createdAt: seed.createdAt,
      genres: seed.genres.map(genre),
      artwork: artworkRows('movie', seed.id, ['poster', 'backdrop']),
      versions,
      extras: seed.id === 'mv-sintel'
        ? [part(`vid-${seed.id}-extra`, 240, { role: 'extra', extraType: 'behind_the_scenes', extraTitle: 'Making Sintel' })]
        : [],
      resume: progress
        ? { videoId: movieVideoId(seed.id), positionSeconds: progress.positionSeconds, progress: progress.positionSeconds / seed.runtime, completed: progress.completed, updatedAt: progress.updatedAt }
        : null,
    }
  })

  const shows: TvShowDetail[] = []
  const episodes: TvEpisodeDetail[] = []
  const episodeRows: TvEpisodeListItem[] = []

  for (const seed of showSeeds) {
    const seasonNumbers = Object.keys(seed.seasons).map(Number)
    const show: TvShowDetail = {
      tvShowId: seed.id,
      title: seed.title,
      sortTitle: seed.title.toLowerCase(),
      year: seed.year,
      overview: `${seed.title} follows its characters through ${seasonNumbers.filter(Boolean).length} season(s).`,
      contentRating: 'TV-PG',
      network: seed.network,
      status: 'Continuing',
      seasonCount: seasonNumbers.filter(Boolean).length,
      episodeCount: Object.values(seed.seasons).flat().length,
      createdAt: seed.createdAt,
      newestEpisodeAt: seed.createdAt,
      genres: seed.genres.map(genre),
      artwork: artworkRows('show', seed.id, ['poster', 'backdrop']),
      seasons: [],
      extras: [],
    }

    for (const seasonNumber of seasonNumbers.sort((a, b) => a - b)) {
      const titles = seed.seasons[seasonNumber]
      const season: TvSeason = {
        tvSeasonId: `se-${seed.id}-${seasonNumber}`,
        number: seasonNumber,
        title: seed.seasonTitles?.[seasonNumber],
        episodeCount: titles.length,
        show: { ...show, seasons: undefined, genres: undefined, artwork: undefined, extras: undefined } as unknown as TvSeason['show'],
      }
      let watchedCount = 0

      titles.forEach((title, index) => {
        const id = episodeId(seed.id, seasonNumber, index + 1)
        const progress = episodeProgress[id]
        if (progress?.completed) watchedCount += 1
        const base = {
          tvEpisodeId: id,
          number: index + 1,
          title,
          overview: `${title}: episode ${index + 1} of ${seed.title}.`,
          airDate: `2025-0${Math.min(9, seasonNumber + 1)}-1${index}`,
          runtimeSeconds: EPISODE_RUNTIME,
          createdAt: seed.createdAt,
        }

        episodeRows.push({
          ...base,
          seasonNumber,
          season: { tvSeasonId: season.tvSeasonId, number: seasonNumber, title: season.title, episodeCount: titles.length },
          videos: [{ videoId: episodeVideoId(id), durationSeconds: EPISODE_RUNTIME }],
          progress: progress ? { positionSeconds: progress.positionSeconds, progress: progress.positionSeconds / EPISODE_RUNTIME, completed: progress.completed } : null,
        })

        episodes.push({
          ...base,
          season,
          show: season.show as TvEpisodeDetail['show'],
          artwork: artworkRows('episode', id, ['still']),
          versions: [version(`${id}-v1`, [part(episodeVideoId(id), EPISODE_RUNTIME)])],
          resume: progress
            ? { videoId: episodeVideoId(id), positionSeconds: progress.positionSeconds, progress: progress.positionSeconds / EPISODE_RUNTIME, completed: progress.completed, updatedAt: progress.updatedAt }
            : null,
        })
      })

      show.seasons.push({ tvSeasonId: season.tvSeasonId, number: seasonNumber, title: season.title, episodeCount: titles.length, watchedCount })
    }

    shows.push(show)
  }

  const movieRow = (movie: MovieDetail): MovieListItem => ({
    movieId: movie.movieId,
    title: movie.title,
    sortTitle: movie.sortTitle,
    year: movie.year,
    runtimeSeconds: movie.runtimeSeconds,
    createdAt: movie.createdAt,
    watched: Boolean(movieProgress[movie.movieId]?.completed),
    rating: null,
    artwork: movie.artwork,
  })

  const showRow = (show: TvShowDetail): TvShowListItem => ({
    tvShowId: show.tvShowId,
    title: show.title,
    sortTitle: show.sortTitle,
    year: show.year,
    network: show.network,
    seasonCount: show.seasonCount,
    episodeCount: show.episodeCount,
    createdAt: show.createdAt,
    newestEpisodeAt: show.newestEpisodeAt,
    watchedEpisodeCount: show.seasons.reduce((sum, season) => sum + season.watchedCount, 0),
    rating: null,
    artwork: show.artwork,
  })

  const episodeById = (id: string) => episodes.find((each) => each.tvEpisodeId === id)

  const historyEntry = (entryId: string, createdAt: string, target: { movieId?: string, episodeId?: string }): CinemaHistoryEntry => {
    if (target.movieId) {
      const movie = movies.find((each) => each.movieId === target.movieId) as MovieDetail
      const progress = movieProgress[movie.movieId]
      return {
        playbackEntryId: entryId,
        positionSeconds: progress.positionSeconds,
        progress: progress.positionSeconds / (movie.runtimeSeconds ?? 1),
        completed: progress.completed,
        createdAt,
        updatedAt: progress.updatedAt,
        video: movie.versions[0].parts[0].video,
        movie: { movieId: movie.movieId, title: movie.title, year: movie.year },
        episode: null,
      }
    }

    const episode = episodeById(target.episodeId as string) as TvEpisodeDetail
    const progress = episodeProgress[episode.tvEpisodeId]
    return {
      playbackEntryId: entryId,
      positionSeconds: progress.positionSeconds,
      progress: progress.positionSeconds / EPISODE_RUNTIME,
      completed: progress.completed,
      createdAt,
      updatedAt: progress.updatedAt,
      video: episode.versions[0].parts[0].video,
      movie: null,
      episode: {
        tvEpisodeId: episode.tvEpisodeId,
        number: episode.number,
        title: episode.title,
        runtimeSeconds: episode.runtimeSeconds,
        season: episode.season,
      },
    }
  }

  // Newest first by createdAt, which is the History page's default order
  const history: CinemaHistoryEntry[] = [
    historyEntry('he-sintel', '2026-12-03T19:45:00.000Z', { movieId: 'mv-sintel' }),
    historyEntry('he-lighthouse-2', '2026-12-03T09:40:00.000Z', { episodeId: episodeId('sh-lighthouse', 1, 2) }),
    historyEntry('he-stickman-2', '2026-12-02T20:50:00.000Z', { episodeId: episodeId('sh-stickman', 1, 2) }),
    historyEntry('he-lighthouse-1', '2026-12-02T08:40:00.000Z', { episodeId: episodeId('sh-lighthouse', 1, 1) }),
    historyEntry('he-stickman-1', '2026-12-01T19:40:00.000Z', { episodeId: episodeId('sh-stickman', 1, 1) }),
    historyEntry('he-bbb', '2026-11-28T18:50:00.000Z', { movieId: 'mv-bbb' }),
  ]

  const continueWatching = () => history.filter((entry) => !entry.completed)

  const nextUpEntry = (showId: string, season: number, number: number, lastCompletedAt: string): CinemaNextUpEntry => {
    const show = shows.find((each) => each.tvShowId === showId) as TvShowDetail
    const episode = episodeById(episodeId(showId, season, number)) as TvEpisodeDetail
    return {
      show: showRow(show),
      episode: { tvEpisodeId: episode.tvEpisodeId, number: episode.number, title: episode.title, overview: episode.overview, runtimeSeconds: episode.runtimeSeconds },
      seasonNumber: season,
      videoId: episode.versions[0].parts[0].videoId,
      lastCompletedAt,
    }
  }

  const nextUp: CinemaNextUpEntry[] = [
    nextUpEntry('sh-lighthouse', 1, 3, '2026-12-03T10:00:00.000Z'),
    // Dropped from Continue Watching: The Stickman Chronicles already has an episode in progress
    nextUpEntry('sh-stickman', 1, 3, '2026-12-01T20:00:00.000Z'),
  ]

  const showOf = (id: string) => showRow(shows.find((each) => each.tvShowId === id) as TvShowDetail)
  const seasonOf = (showId: string, number: number) => {
    const season = shows.find((each) => each.tvShowId === showId)?.seasons.find((each) => each.number === number)
    return season ? { tvSeasonId: season.tvSeasonId, number, title: season.title, episodeCount: season.episodeCount } : null
  }

  const recentlyAddedTv: RecentlyAddedTvItem[] = [
    { kind: 'series', show: showOf('sh-orbit'), season: null, episode: null, episodeCount: 2, addedAt: '2026-12-02T18:00:00.000Z', poster: null },
    { kind: 'season', show: showOf('sh-stickman'), season: seasonOf('sh-stickman', 2), episode: null, episodeCount: 3, addedAt: '2026-12-02T12:00:00.000Z', poster: { ownerType: 'show', ownerId: 'sh-stickman' } },
    {
      kind: 'episode',
      show: showOf('sh-lighthouse'),
      season: seasonOf('sh-lighthouse', 1),
      episode: { tvEpisodeId: episodeId('sh-lighthouse', 1, 4), number: 4, title: 'Storm' },
      episodeCount: 1,
      addedAt: '2026-12-01T12:00:00.000Z',
      poster: { ownerType: 'show', ownerId: 'sh-lighthouse' },
    },
  ]

  const unsorted: CinemaUnsortedVideo[] = [
    { cinemaVideoId: 'cv-unsorted-1', videoId: 'vid-unsorted-1', fileName: 'holiday-2019.webm', relativePath: 'Home videos/holiday-2019.webm', durationSeconds: 30, createdAt: '2026-11-02T12:00:00.000Z' },
  ]

  const genreCounts = (): CinemaGenreWithCounts[] => genres.map((each) => ({
    ...each,
    movieCount: movies.filter((movie) => movie.genres.some((g) => g.cinemaGenreId === each.cinemaGenreId)).length,
    showCount: shows.filter((show) => show.genres.some((g) => g.cinemaGenreId === each.cinemaGenreId)).length,
  }))

  const counts = (): CinemaCounts => ({
    movies: movies.length,
    shows: shows.length,
    episodes: episodes.length,
    unsorted: unsorted.length,
  })

  // Every playable part, by video id, hydrated the way GET /cinema/videos answers
  const videoContext = (videoId: string): CinemaVideoContext | null => {
    for (const movie of movies) {
      const found = [...movie.versions.flatMap((each) => each.parts), ...movie.extras].find((each) => each.videoId === videoId)
      if (found) return { ...found, movie: { movieId: movie.movieId, title: movie.title, year: movie.year }, episode: null, season: null, show: null }
    }
    for (const episode of episodes) {
      const found = episode.versions.flatMap((each) => each.parts).find((each) => each.videoId === videoId)
      if (found) {
        return {
          ...found,
          movie: null,
          episode: { tvEpisodeId: episode.tvEpisodeId, number: episode.number, title: episode.title },
          season: episode.season,
          show: episode.show,
        }
      }
    }
    const loose = unsorted.find((each) => each.videoId === videoId)
    return loose ? { ...part(loose.videoId, 30, { role: 'unsorted', fileName: loose.fileName }), movie: null, episode: null, season: null, show: null } : null
  }

  /*
    The account's libraries, and the library each movie and show's files live in. One library by
    default, so the header has nothing to switch between; `twoLibraries` splits it.
  */
  const libraries: MediaLibrary[] = [{ id: 1, libraryId: MAIN_LIBRARY, name: 'Films & Series', paths: ['/media'] }]
  const libraryOf: Record<string, string> = {}
  const inLibraries = (ownerId: string, query: URLSearchParams) => {
    const scope = (query.get('libraries') ?? '').split(',').filter(Boolean)
    return !scope.length || scope.includes(libraryOf[ownerId] ?? MAIN_LIBRARY)
  }

  return {
    libraries,
    libraryOf,
    inLibraries,
    genres: genreCounts,
    counts,
    movies,
    movieRow,
    shows,
    showRow,
    episodes,
    episodeRows,
    history,
    continueWatching,
    nextUp,
    recentlyAddedTv,
    unsorted,
    videoContext,
  }
}

// Continue Watching as the Fire TV builds it from this fixture: newest first, deduplicated by show
export const CW_KEYS = ['movie:mv-sintel', 'show:sh-lighthouse', 'show:sh-stickman']

// Gives a movie's file a type no browser plays (an AVI's), so playing it goes through the server's conversion
export const undecodable = (media: MediaFixture, movieId: string) => {
  const file = media.movies.find((movie) => movie.movieId === movieId)?.versions?.[0]?.parts[0]?.video?.file

  if (file) {
    file.mimeType = 'video/x-msvideo'
  }
}

// 130 more movies, 138 in all: enough that the Movies grid pages and virtualizes
export const manyMovies = () => {
  const media = createMedia()
  const base = media.movies.find((movie) => movie.movieId === 'mv-tears') ?? media.movies[0]
  for (let i = 1; i <= 130; i++) {
    const n = String(i).padStart(3, '0')
    media.movies.push({ ...base, movieId: `mv-x${n}`, title: `Open Movie ${n}`, sortTitle: `open movie ${n}`, artwork: i % 3 ? base.artwork : [] })
  }
  return media
}

// The household's two libraries: three animated movies and The Stickman Chronicles in the kids' one, the rest in the main one
export const twoLibraries = (media: MediaFixture = createMedia()) => {
  media.libraries.splice(0, media.libraries.length,
    { id: 1, libraryId: MAIN_LIBRARY, name: 'Films & Series', paths: ['/media/main'] },
    { id: 2, libraryId: KIDS_LIBRARY, name: 'Kids', paths: ['/media/kids'] })
  for (const id of [...KIDS_MOVIES, ...KIDS_SHOWS]) media.libraryOf[id] = KIDS_LIBRARY
  return media
}
