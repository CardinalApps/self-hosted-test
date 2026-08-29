export type FailureKind = 'unauthorized' | 'forbidden' | 'unreachable' | 'http'

/**
 * The message of a MediaServerError is written for a language model to read
 * back to a user, so it states what happened and what a human has to do next.
 */
export class MediaServerError extends Error {
  readonly kind: FailureKind
  readonly status?: number

  constructor(kind: FailureKind, message: string, status?: number) {
    super(message)
    this.name = 'MediaServerError'
    this.kind = kind
    this.status = status
  }
}

export interface HttpFailure {
  baseUrl: string
  path: string
  status: number
  body: unknown
}

export interface TransportFailure {
  baseUrl: string
  cause: unknown
}

function bodyCode(body: unknown): string | undefined {
  if (body && typeof body === 'object' && typeof (body as { code?: unknown }).code === 'string') {
    return (body as { code: string }).code
  }
  return undefined
}

function bodyMessage(body: unknown): string | undefined {
  if (typeof body === 'string') return body.trim().slice(0, 500) || undefined

  if (body && typeof body === 'object') {
    const message = (body as { message?: unknown }).message
    if (typeof message === 'string') return message
    if (Array.isArray(message)) return message.join('; ')
  }

  return undefined
}

export function describeHttpFailure({ baseUrl, path, status, body }: HttpFailure): MediaServerError {
  const code = bodyCode(body)
  const message = bodyMessage(body)

  if (status === 401) {
    return new MediaServerError('unauthorized', [
      `The Media Server at ${baseUrl} rejected the personal access token (HTTP 401${code ? `, ${code}` : ''}).`,
      'The token has been revoked, has expired, or is unknown to this server.',
      'It cannot be refreshed: a person must sign in to the Admin app, issue a new',
      'personal access token from their user profile, and supply it as CARDINAL_MCP_TOKEN.',
    ].join(' '), status)
  }

  if (status === 403) {
    return new MediaServerError('forbidden', [
      `The Media Server refused ${path} (HTTP 403${code ? `, ${code}` : ''}).`,
      'The token is valid, but its user is not permitted to do this.',
      'Access is role-based: a user holds roles, each role grants capabilities,',
      'and every endpoint requires specific capabilities. A server administrator',
      'must grant that user a role carrying the missing capability.',
    ].join(' '), status)
  }

  return new MediaServerError(
    'http',
    `The Media Server returned HTTP ${status} for ${path}${message ? `: ${message}` : '.'}`,
    status,
  )
}

/**
 * Node's fetch reports a refused connection as `TypeError: fetch failed` whose
 * cause is an AggregateError with no message of its own, so the text worth
 * showing is the deepest one in the chain.
 */
function deepestReason(error: unknown): string {
  let current: unknown = error
  let best = ''
  const seen = new Set<unknown>()

  while (current instanceof Error && !seen.has(current)) {
    seen.add(current)

    const code = (current as { code?: unknown }).code
    if (current.message) best = current.message
    else if (typeof code === 'string') best = code

    current = current instanceof AggregateError && current.errors.length
      ? current.errors[0]
      : current.cause
  }

  if (best) return best
  return typeof error === 'string' && error ? error : 'no further detail'
}

export function describeTransportFailure({ baseUrl, cause }: TransportFailure): MediaServerError {
  const reason = deepestReason(cause)

  return new MediaServerError('unreachable', [
    `Cardinal Media Server is unreachable at ${baseUrl} (${reason}).`,
    'Check that the server is running and that CARDINAL_MCP_URL points at it.',
  ].join(' '))
}
