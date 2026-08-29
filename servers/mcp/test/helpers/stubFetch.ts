export interface StubRoute {
  status?: number
  body?: unknown
  /** Thrown instead of responding, to simulate a transport failure. */
  throws?: Error
}

export type StubRouteFactory = StubRoute | ((init: RequestInit) => StubRoute)

/**
 * Builds a fetch stand-in from a map of pathname to canned response. Any
 * pathname not in the map responds 404. A route may be a function so a test
 * can vary the response by request headers.
 */
export function stubFetch(routes: Record<string, StubRouteFactory>): typeof fetch {
  return (async (input: string, init: RequestInit = {}) => {
    const { pathname } = new URL(input)
    const factory = routes[pathname]

    if (!factory) {
      return new Response(JSON.stringify({ message: 'Not Found' }), {
        status: 404,
        headers: { 'content-type': 'application/json' },
      })
    }

    const route = typeof factory === 'function' ? factory(init) : factory

    if (route.throws) throw route.throws

    return new Response(JSON.stringify(route.body ?? null), {
      status: route.status ?? 200,
      headers: { 'content-type': 'application/json' },
    })
  }) as unknown as typeof fetch
}

export function authHeaderOf(init: RequestInit): string | undefined {
  return (init.headers as Record<string, string> | undefined)?.Authorization
}

export const CONFIG = { baseUrl: 'http://localhost:3380', token: 'cardinal_pat_testtoken' }
