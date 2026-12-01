export enum TopologicalEnv {
  DEV = "dev",
  PROD = 'prod',
}

export type Endpoint = `/${string}`

// Unfortunately the apps use a mix of shorthand and long form names
// (dev/development). This type allows for any of them.
export type MixedAppEnv = 'dev' | 'development' | 'prod' | 'production'

export type HTTPMethod = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'

export enum InfrastructureProvider {
  AZURE = "Microsoft Azure",
  AWS = "Amazon Web Services",
  GCP = "Google Cloud Platform",
}

export enum CloudService {
  ACCOUNT = "account",
  AUTH = "auth",
  BACKUPS = "backups",
  BEV = "bev",
  CATALOG = "catalog",
  HELP = "help",
  INTAKE = "intake",
  POPULARITY = "popularity",
  REMOTE_ACCESS = "remote-access",
  STATUS = "status",
  UPTIME = "uptime",
  WEBSITE = "website",
}

export type CloudApp = {
  provider: InfrastructureProvider,
  service: CloudService,
  entry: Record<TopologicalEnv, string>,
}

/*
  `entry` is the canonical address of each service: the account portal and every edge API answer on
  cardinalapps.cloud, so the session cookie the IDP sets is first-party to every Cardinal-hosted
  app. The auth.cardinalcloud.io and account.cardinalapps.io names stay live as aliases, purely for the
  servers and bundles already in the field that have the old address compiled in. Remote Access
  keeps its own zone.
*/
export const CloudEdge = {
  account: {
    provider: InfrastructureProvider.AZURE,
    name: 'Account Portal',
    entry: {
      dev: 'http://localhost:3077',
      prod: 'https://account.cardinalapps.cloud',
    },
  },
  auth: {
    provider: InfrastructureProvider.AZURE,
    name: 'Authentication',
    entry: {
      dev: 'http://localhost:4013',
      prod: 'https://auth-api.cardinalapps.cloud',
    },
  },
  backups: {
    provider: InfrastructureProvider.AZURE,
    name: 'Secure Backups',
    entry: {
      dev: 'http://localhost:4046',
      prod: 'https://backups-api.cardinalapps.cloud',
    },
  },
  // Popularity and Metadata, under /popularity and /metadata. The popularity entry below is the same server
  catalog: {
    provider: InfrastructureProvider.AZURE,
    name: 'Catalog',
    entry: {
      dev: 'http://localhost:4042',
      prod: 'https://catalog-api.cardinalapps.cloud',
    },
  },
  intake: {
    provider: InfrastructureProvider.AZURE,
    name: 'Intake',
    entry: {
      dev: 'http://localhost:4024',
      prod: 'https://intake-api.cardinalapps.cloud',
    },
  },
  // The Catalog server's legacy hostname, which Media Servers in the field call with unprefixed paths
  popularity: {
    provider: InfrastructureProvider.AZURE,
    name: 'Popularity Data Pool',
    entry: {
      dev: 'http://localhost:4042',
      prod: 'https://popularity-api.cardinalapps.cloud',
    },
  },
  'remote-access': {
    provider: InfrastructureProvider.AZURE,
    name: 'Remote Access',
    entry: {
      dev: 'http://localhost:4037',
      prod: 'https://api.cardinalapps.host',
    },
  },
  // The uptime server behind the status page, not the Media Server heartbeats that intake serves
  uptime: {
    provider: InfrastructureProvider.AZURE,
    name: 'Uptime Server',
    entry: {
      dev: 'http://localhost:4055',
      prod: 'https://uptime-api.cardinalapps.cloud',
    },
  },
} as const

// Data-plane hostname for the Backups Gateway Worker. NOT a CloudEdge entry: clients never
// hardcode it — sessions return gatewayUrl at runtime; this seeds the Backup Server's config.
// On cardinalapps.cloud, not cardinalapps.host: that zone is reserved for Remote Access.
export const BACKUPS_GATEWAY_HOSTNAME = 'backups-io.cardinalapps.cloud'

// Maps the shorthand and long form env names onto the topology's two environments
const resolveEnv = (mixedEnv: MixedAppEnv): TopologicalEnv | undefined => {
  if (mixedEnv === 'dev' || mixedEnv === 'development') {
    return TopologicalEnv.DEV
  } else if (mixedEnv === 'prod' || mixedEnv === 'production') {
    return TopologicalEnv.PROD
  }
}

/**
 * Moves a dev address on localhost onto the host the page was loaded from. Every dev service runs on
 * the dev machine, so a device that opened a dev server by the machine's LAN address reaches the
 * services by that address too. Outside a browser there is no page, and localhost stands.
 */
export const onDevPageHost = (url: string): string => {
  const hostname = (globalThis as { location?: { hostname?: string } }).location?.hostname

  return hostname ? url.replace(/^http:\/\/localhost(?=[:/]|$)/, `http://${hostname}`) : url
}

/**
 * Returns the URL of a Cardinal Cloud service.
 */
export const getCloudServiceURL = (
  mixedEnv: MixedAppEnv,
  service: CloudService,
) => {
  const resolvedEnv = resolveEnv(mixedEnv)
  // @ts-ignore
  const url: string = CloudEdge[service].entry[resolvedEnv]

  return resolvedEnv === TopologicalEnv.DEV ? onDevPageHost(url) : url
}
