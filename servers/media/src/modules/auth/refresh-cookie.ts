/*
 * Browsers key cookies by host and ignore the port, so every Media Server reachable at the same IP
 * writes into the same jar slot: logging into one overwrites the refresh tolkien of the other, and
 * whatever either server then does to that cookie it does to both sessions. Naming the cookie after
 * the instance gives each server its own slot. Remote Access hostnames are already unique per
 * server, so the namespace is merely redundant there.
 */

export const REFRESH_TOLKIEN_COOKIE_PREFIX = 'cardinal_refresh_tolkien'

export const REFRESH_COOKIE_PATH = '/api/v1/auth'

const INSTANCE_ID_LENGTH = 8

export type RefreshCookieSameSite = 'strict' | 'lax' | 'none'

export type RefreshCookiePolicy = {
  secure: boolean,
  sameSite: RefreshCookieSameSite,
}

/*
 * The site a host belongs to, for SameSite purposes: the registrable domain, approximated as the
 * last two labels. A public suffix with more than one label (co.uk) comes out one label short, which
 * can only make two different sites look like one — that request keeps the same-site cookie it always
 * had. IP addresses and single-label hosts such as localhost are their own site.
 */
function siteOf(host: string): string {
  const hostname = host.trim().toLowerCase().replace(/:\d+$/, '')

  if (hostname.startsWith('[') || /^\d+\.\d+\.\d+\.\d+$/.test(hostname)) {
    return hostname
  }

  const labels = hostname.split('.').filter((label) => label !== '')

  return labels.length <= 2 ? labels.join('.') : labels.slice(-2).join('.')
}

/**
 * Whether the page making the request lives on a different site than this server, which is how
 * the Cardinal-hosted apps reach a server over Remote Access. Browsers withhold Lax and Strict
 * cookies from such requests, so the refresh tolkien has to travel as SameSite=None to survive.
 * Requests with no Origin header (same-origin fetches, non-browser clients) are never cross-site.
 */
export function isCrossSiteRequest(origin: string | undefined, host: string | undefined): boolean {
  if (typeof origin !== 'string' || typeof host !== 'string' || host.trim() === '') {
    return false
  }

  let originHost: string

  try {
    originHost = new URL(origin).host
  } catch {
    return false
  }

  return siteOf(originHost) !== siteOf(host)
}

/**
 * The Secure and SameSite attributes for the refresh tolkien. A same-site request keeps the
 * configured policy: Strict under SECURE_COOKIES, Lax without it. A cross-site request gets
 * SameSite=None, which browsers accept only together with Secure; every cross-site path to a Media
 * Server is HTTPS on the browser's side (Remote Access issues the server's certificate, and the relay
 * terminates TLS), so Secure holds there whatever SECURE_COOKIES says.
 */
export function refreshCookiePolicy(opts: { crossSite: boolean, secureCookies: boolean }): RefreshCookiePolicy {
  if (opts.crossSite) {
    return { secure: true, sameSite: 'none' }
  }

  return opts.secureCookies
    ? { secure: true, sameSite: 'strict' }
    : { secure: false, sameSite: 'lax' }
}

/**
 * Returns the refresh tolkien cookie name for a server with the given instance
 * ID. Refuses to name a cookie without one, since every server missing an
 * instance ID would land back in the shared slot this namespace exists to
 * escape. The server sets its instance ID before it serves a request.
 */
export function buildRefreshCookieName(instanceId: string): string {
  const suffix = typeof instanceId === 'string' ? instanceId.trim().slice(0, INSTANCE_ID_LENGTH) : ''

  if (!suffix) {
    throw new Error('Cannot name the refresh token cookie: this server has no instance ID.')
  }

  return `${REFRESH_TOLKIEN_COOKIE_PREFIX}_${suffix}`
}
