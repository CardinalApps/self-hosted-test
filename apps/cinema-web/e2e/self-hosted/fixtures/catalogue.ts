import { asGuest } from './server'

/*
  Titles from the indexed fixture library (servers/media/tests/fixtures/generate-cinema-fixtures.mjs),
  looked up on the server by name so a journey can name the file it plays.
*/

type MovieRow = { movieId: string, title: string }
type MovieDetail = { movieId: string, versions: { parts: { videoId: string, fileName: string }[] }[] }

export type FixtureMovie = { movieId: string, videoId: string, fileName: string }

export const fixtureMovie = async (title: string): Promise<FixtureMovie> => {
  const [rows] = await asGuest<[MovieRow[], number]>('/cinema/movies?take=500')
  const row = rows.find((movie) => movie.title === title)
  if (!row) {
    throw new Error(`The server has no movie titled ${title}: was the fixture library indexed?`)
  }
  const detail = await asGuest<MovieDetail>(`/cinema/movie/${row.movieId}`)
  const part = detail.versions[0].parts[0]
  return { movieId: row.movieId, videoId: part.videoId, fileName: part.fileName }
}

type ShowRow = { tvShowId: string, title: string }

export const fixtureShow = async (title: string): Promise<string> => {
  const [rows] = await asGuest<[ShowRow[], number]>('/cinema/shows?take=500')
  const row = rows.find((show) => show.title === title)
  if (!row) {
    throw new Error(`The server has no show titled ${title}: was the fixture library indexed?`)
  }
  return row.tvShowId
}
