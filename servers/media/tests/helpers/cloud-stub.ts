/**
 * A stand-in for Cardinal's cloud at the fetch boundary.
 *
 * The Media Server reaches every cloud service through `fetch`, so replacing it
 * covers the whole chain a proxied call travels — minting a server token,
 * exchanging it for an access token, and the call itself — without any of the
 * services under test knowing they are being watched.
 */

export type CloudCall = {
  method: string,
  url: string,
  path: string,
  body: Record<string, unknown> | null,
  headers: Record<string, string>,
}

export type CloudReply = {
  status: number,
  body?: unknown,
}

export type CloudStub = {
  calls: CloudCall[],
  callsTo: (method: string, pathFragment: string) => CloudCall[],
  restore: () => void,
}

/**
 * Builds a JWT-shaped string that jwtDecode can parse. Nothing verifies the
 * signature here; the cloud that would is the thing being stubbed.
 */
export function buildFakeCloudJWT(payload: object): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url')
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url')
  return `${header}.${body}.fakesig`
}

/**
 * A cloud access token with plenty of life left, so the refresher does not
 * immediately exchange it again.
 */
export function freshAccessToken(): string {
  return buildFakeCloudJWT({ exp: Math.floor(Date.now() / 1000) + 3600 })
}

/**
 * Replaces global fetch with `handler`. Anything the handler does not answer
 * comes back as an unreachable cloud, which is what an unexpected call should
 * look like to the code under test.
 */
export function installCloudStub(handler: (call: CloudCall) => CloudReply | undefined): CloudStub {
  const original = global.fetch
  const calls: CloudCall[] = []

  global.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString()
    const call: CloudCall = {
      method: (init?.method || 'GET').toUpperCase(),
      url,
      path: new URL(url).pathname + new URL(url).search,
      body: init?.body ? JSON.parse(init.body as string) : null,
      headers: (init?.headers || {}) as Record<string, string>,
    }

    calls.push(call)

    const reply = handler(call) || { status: 503, body: { message: 'No stub for this call' } }
    const serialized = reply.body === undefined ? '' : JSON.stringify(reply.body)

    return {
      status: reply.status,
      ok: reply.status >= 200 && reply.status < 300,
      json: async () => (serialized ? JSON.parse(serialized) : null),
      text: async () => serialized,
    }
  }) as typeof fetch

  return {
    calls,
    callsTo: (method, pathFragment) => calls.filter(
      (call) => call.method === method.toUpperCase() && call.path.includes(pathFragment),
    ),
    restore: () => {
      global.fetch = original
    },
  }
}
