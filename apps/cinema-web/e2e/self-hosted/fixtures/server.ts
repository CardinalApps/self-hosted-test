import { randomUUID } from 'node:crypto'
import { deleteLocalUser, MEDIA_SERVER_ORIGIN, seedLocalUser } from '@cardinalapps/e2e-helpers'

/*
  The suite's own calls to the Media Server, from Node: to set up what a journey needs and to read
  back what the app made the server record.
*/

const API = `${MEDIA_SERVER_ORIGIN}/api/v1`

type Init = NonNullable<Parameters<typeof fetch>[1]>

export const api = async <T>(path: string, init: Init = {}): Promise<T> => {
  const res = await fetch(`${API}${path}`, { ...init, headers: { 'Content-Type': 'application/json', ...init.headers } })
  if (!res.ok) {
    throw new Error(`${init.method ?? 'GET'} ${path} failed (${res.status}): ${await res.text()}`)
  }
  return res.json() as Promise<T>
}

// Signs in as the guest account, which holds the Administrator role on a fresh server
export const guestToken = async (): Promise<string> => {
  const users = await api<{ userId: string, designation: string | null }[]>('/users/public')
  const guest = users.find((user) => user.designation === 'guest_account')
  if (!guest) {
    throw new Error('The Media Server has no guest account, which the self-hosted suite signs in with')
  }
  const { JWT } = await api<{ JWT: string }>('/auth/login', {
    method: 'POST',
    headers: { 'cardinal-app': 'admin' },
    body: JSON.stringify({ userId: guest.userId }),
  })
  return JWT
}

export const asGuest = async <T>(path: string, init: Init = {}): Promise<T> => (
  api<T>(path, { ...init, headers: { ...init.headers, Authorization: `Bearer ${await guestToken()}` } })
)

export type Counts = { movies: number, shows: number, episodes: number, unsorted: number }

export const cinemaCounts = () => asGuest<Counts>('/cinema/counts')

/*
  A local account with a password the test knows, made through the dev endpoints and removed after.
  The removal is best effort: the server refuses to delete a user with Cinema history (a foreign key
  failure), and a failed cleanup must not hide the journey's own result.
*/
export const withLocalUser = async (run: (user: { username: string, password: string }) => Promise<void>) => {
  const username = `e2e-${randomUUID().slice(0, 8)}`
  const password = 'TestPass123!'
  const { userId } = await seedLocalUser({ username, password, role: 'cinema_user' })
  try {
    await run({ username, password })
  } finally {
    await deleteLocalUser(userId).catch(() => undefined)
  }
}
