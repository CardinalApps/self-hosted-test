export type RouteLabel = 'local' | 'local-remote-access' | 'remote-access' | 'relay' | 'remote'

const REMOTE_ACCESS_SUFFIX = '.connect.cardinalapps.host'

const isPrivate = (host: string) => {
  if (host === 'localhost' || host.endsWith('.local')) {
    return true
  }
  const parts = host.split('.')
  if (parts.length !== 4 || parts.some((part) => !/^\d+$/.test(part))) {
    return false
  }
  const [a, b] = parts.map(Number)

  return a === 10 || a === 127 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31)
}

/*
  How the user menu names the way to the server, as the TV's `describe` does: the relay, a private
  address, a Remote Access name (whose first label is the server's IP with dashes), or anything else.
*/
export const routeOf = (origin: string, kind: 'direct' | 'relay' | null): RouteLabel => {
  if (kind === 'relay' || origin.toLowerCase().includes('/relay/')) {
    return 'relay'
  }

  let host: string
  try {
    host = new URL(origin).hostname.toLowerCase()
  } catch {
    return 'remote'
  }

  if (isPrivate(host)) {
    return 'local'
  }

  if (host.endsWith(REMOTE_ACCESS_SUFFIX)) {
    return isPrivate(host.split('.')[0].replace(/-/g, '.')) ? 'local-remote-access' : 'remote-access'
  }

  return 'remote'
}
