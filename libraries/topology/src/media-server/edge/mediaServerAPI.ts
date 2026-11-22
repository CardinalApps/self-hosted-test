import { getBearerToken } from '../../bearerToken'
import { isDemoMediaServer } from '../demo'

// The header a Media Server, and the relay in front of one, read the cloud user's token from.
export const CLOUD_TOKEN_HEADER = 'CardinalTolkien'

/*
 * `fetch` for anything bound for a Cardinal Media Server, over whichever path the connection walk
 * settled on: the server that serves the app, a direct Remote Access hostname, or the relay.
 * Attaches the cloud user's token from the registered bearer token provider under CardinalTolkien
 * unless the caller already set it. The Media Server reads that header to attach the cloud user;
 * the relay reads it as the credential that admits the request, which keeps Authorization free for
 * the Media Server's own token. Everything else about the request is the caller's, except that the
 * public demo never gets the cloud token, whoever set it: it is a server anyone can sign in to.
 */
export const mediaServerAPI = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined))

  if (isDemoMediaServer(input instanceof Request ? input.url : input)) {
    headers.delete(CLOUD_TOKEN_HEADER)
  } else if (!headers.has(CLOUD_TOKEN_HEADER)) {
    const token = await getBearerToken()

    if (token) {
      headers.set(CLOUD_TOKEN_HEADER, token)
    }
  }

  return fetch(input, { ...init, headers })
}
