import { IncomingHttpHeaders } from 'http'

/*
 * A page on another site cannot use this server's refresh cookie: browsers withhold Lax and Strict
 * cookies from cross-site requests, WebKit withholds third-party cookies whatever their attributes,
 * and through the Remote Access relay the cookie's path would not match anyway. Sec-Fetch-Site is
 * the browser's own verdict and every current browser sends it; the Origin comparison is the
 * fallback for the ones that do not. When neither says cross-site, the caller is a same-site page
 * or not a browser at all, and cookies work as they always have.
 */
export function isCrossSiteRequest(headers: IncomingHttpHeaders, ownHostnames: string[]): boolean {
  const fetchSite = firstValue(headers['sec-fetch-site'])

  if (fetchSite) {
    return fetchSite.toLowerCase() === 'cross-site'
  }

  const originSite = siteOfOrigin(firstValue(headers.origin))

  if (!originSite) {
    return false
  }

  // The relay strips the Host header, so the server's own hostnames stand in for it there
  const sameSites = [firstValue(headers.host), ...ownHostnames]
    .filter((host): host is string => !!host)
    .map(siteOf)

  return !sameSites.includes(originSite)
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

function siteOfOrigin(origin: string | undefined): string | undefined {
  if (!origin) {
    return undefined
  }

  try {
    return siteOf(new URL(origin).host) || undefined
  } catch {
    return undefined
  }
}

function firstValue(header: string | string[] | undefined): string | undefined {
  return Array.isArray(header) ? header[0] : header
}
