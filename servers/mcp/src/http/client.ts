import type { McpConfig } from '../config'

import { describeHttpFailure, describeTransportFailure } from './errors'

export interface GetOptions {
  /**
   * Send no Authorization header. A rejected token makes the Media Server
   * answer 401 in middleware, before routing, so this is the only way to read
   * the endpoints that need no authentication.
   */
  anonymous?: boolean
}

export interface MediaServerClient {
  baseUrl: string
  get<T = unknown>(path: string, options?: GetOptions): Promise<T>
}

export interface ClientOptions {
  timeoutMs?: number
}

const DEFAULT_TIMEOUT_MS = 15_000

export function createMediaServerClient(
  config: McpConfig,
  fetchImpl: typeof fetch = fetch,
  options: ClientOptions = {},
): MediaServerClient {
  const { baseUrl, token } = config
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS

  async function get<T>(path: string, options: GetOptions = {}): Promise<T> {
    let response: Response

    // The server accepts the token bare or behind a scheme word; bare is what
    // its own spec documents.
    const headers: Record<string, string> = options.anonymous
      ? { Accept: 'application/json' }
      : { Authorization: token, Accept: 'application/json' }

    try {
      response = await fetchImpl(`${baseUrl}${path}`, {
        method: 'GET',
        headers,
        signal: AbortSignal.timeout(timeoutMs),
      })
    } catch (cause) {
      throw describeTransportFailure({ baseUrl, cause })
    }

    const text = await response.text()
    let body: unknown = null

    if (text) {
      try {
        body = JSON.parse(text)
      } catch {
        body = text
      }
    }

    if (!response.ok) {
      throw describeHttpFailure({ baseUrl, path, status: response.status, body })
    }

    return body as T
  }

  return { baseUrl, get }
}
