import ensureSetUp from '../global-setup'
import { asGuest, cinemaCounts } from './fixtures/server'

/*
  Completes first-time setup (the shared global setup), then indexes the server's movie and TV folders
  if it holds no movies yet, so a fresh throwaway server needs nothing done to it by hand. A server
  that already has a catalogue is left alone.
*/
export default async function globalSetup(): Promise<void> {
  await ensureSetUp()

  if ((await cinemaCounts()).movies > 0) {
    return
  }

  await asGuest('/index/run', {
    method: 'POST',
    body: JSON.stringify({ indexMusic: false, indexPhotos: false, indexMovies: true, indexTV: true, type: 'full' }),
  })

  const deadline = Date.now() + 120_000
  while (Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 1000))
    const { state } = await asGuest<{ state: string }>('/index/state')
    const { movies, shows } = await cinemaCounts()
    if (state === 'idle' && movies > 0 && shows > 0) {
      return
    }
  }
  throw new Error('Indexing the movie and TV folders did not finish within two minutes')
}
