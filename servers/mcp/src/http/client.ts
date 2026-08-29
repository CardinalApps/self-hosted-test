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
  post<T = unknown>(path: string, body?: unknown): Promise<T>
  put<T = unknown>(path: string, body?: unknown): Promise<T>
  delete<T = unknown>(path: string): Promise<T>
}

export interface ClientOptions {
  timeoutMs?: number
}

interface RequestInput {
  method: string
  path: string
  body?: unknown
  anonymous?: boolean
}

const DEFAULT_TIMEOUT_MS = 15_000

export function createMediaServerClient(
  config: McpConfig,
  fetchImpl: typeof fetch = fetch,
  options: ClientOptions = {},
): MediaServerClient {
  const { baseUrl, token } = config
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS

  async function request<T>({ method, path, body, anonymous }: RequestInput): Promise<T> {
    let response: Response

    // The server accepts the token bare or behind a scheme word; bare is what
    // its own spec documents.
    const headers: Record<string, string> = anonymous
      ? { Accept: 'application/json' }
      : { Authorization: token, Accept: 'application/json' }

    if (body !== undefined) headers['Content-Type'] = 'application/json'

    try {
      response = await fetchImpl(`${baseUrl}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      })
    } catch (cause) {
      throw describeTransportFailure({ baseUrl, cause })
    }

    const text = await response.text()
    let parsed: unknown = null

    if (text) {
      try {
        parsed = JSON.parse(text)
      } catch {
        parsed = text
      }
    }

    if (!response.ok) {
      throw describeHttpFailure({ baseUrl, path, status: response.status, body: parsed })
    }

    return parsed as T
  }

  return {
    baseUrl,
    get: <T>(path: string, options: GetOptions = {}) =>
      request<T>({ method: 'GET', path, anonymous: options.anonymous }),
    post: <T>(path: string, body?: unknown) => request<T>({ method: 'POST', path, body }),
    put: <T>(path: string, body?: unknown) => request<T>({ method: 'PUT', path, body }),
    delete: <T>(path: string) => request<T>({ method: 'DELETE', path }),
  }
}
