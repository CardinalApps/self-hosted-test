/**
 * An outbound request that never came back with an answer. Carries what was attempted and the
 * reason underneath it, both of which are gone by the time a job reports its own failure.
 */
export class OutboundRequestError extends Error {
  constructor(readonly target: string, readonly reason: string) {
    super(`${target} failed: ${reason}`)
    this.name = 'OutboundRequestError'
  }
}

/**
 * What is safe to log about a request: the method, the host and the path. The query string is
 * dropped because session ids, upload ids and, on some hops, the token itself travel there.
 */
export function requestTarget(method: string, url: string): string {
  try {
    const { host, pathname } = new URL(url)

    return `${method} ${host}${pathname}`
  } catch {
    return `${method} ${String(url).split('?')[0]}`
  }
}

/*
 * undici reports every connection-level failure as `TypeError: fetch failed` and leaves the real
 * reason in the cause chain — ECONNRESET, ENOTFOUND, ETIMEDOUT, a certificate error — sometimes
 * behind an AggregateError with one entry per address it tried.
 */
export function failureReason(error: unknown): string {
  let current: unknown = error
  let message = ''
  const seen = new Set<unknown>()

  while (current instanceof Error && !seen.has(current)) {
    seen.add(current)

    const code = (current as { code?: unknown }).code
    if (typeof code === 'string' && code) {
      return code
    }

    if (current.message) {
      message = current.message
    }

    current = current instanceof AggregateError && current.errors.length
      ? current.errors[0]
      : (current as { cause?: unknown }).cause
  }

  return message || String(error ?? 'unknown error')
}

// An error as one line, with the transport reason a bare `fetch failed` would otherwise hide.
export function describeError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error ?? 'unknown error')
  const reason = failureReason(error)

  return reason && reason !== message && !message.includes(reason) ? `${message}: ${reason}` : message
}

/**
 * Runs an operation again when the far end never answered. A refusal is an answer and is raised
 * immediately: only the caller knows whether repeating its request is safe.
 */
export async function retryOutbound<T>(
  operation: (attempt: number) => Promise<T>,
  { attempts, delayMs }: { attempts: number, delayMs: number },
): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await operation(attempt)
    } catch (error) {
      if (attempt >= attempts || !(error instanceof OutboundRequestError)) {
        throw error
      }

      await new Promise((resolve) => setTimeout(resolve, delayMs * attempt))
    }
  }
}
