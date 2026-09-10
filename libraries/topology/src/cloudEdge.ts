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
  CMS = "cms",
  HELP = "help",
  INTAKE = "intake",
  POPULARITY = "popularity",
  REMOTE_ACCESS = "remote-access",
  STATUS = "status",
  WEBSITE = "website",
}

export type CloudApp = {
  provider: InfrastructureProvider,
  service: CloudService,
  entry: Record<TopologicalEnv, string>,
  browserEntry?: Record<TopologicalEnv, string>,
}

/*
  `entry` is the address servers use. `browserEntry`, where present, is the address a page a
  person opens should use instead: the account portal and the IDP live on cardinalapps.cloud so
  that the session cookie the IDP sets is first-party to every Cardinal-hosted app. The old names
  stay as aliases for the servers in the field that have `entry` compiled in, and for the
  self-hosted bundles that open the old portal origin as their SSO popup.
*/
export const CloudEdge = {
  account: {
    provider: InfrastructureProvider.AZURE,
    name: 'Account Portal',
    entry: {
      dev: 'http://localhost:3077',
      prod: 'https://account.cardinalapps.io',
    },
    browserEntry: {
      dev: 'http://localhost:3077',
      prod: 'https://account.cardinalapps.cloud',
    },
  },
  auth: {
    provider: InfrastructureProvider.AZURE,
    name: 'Authentication',
    entry: {
      dev: 'http://localhost:4013',
      prod: 'https://auth.cardinalcloud.io',
    },
    browserEntry: {
      dev: 'http://localhost:4013',
      prod: 'https://auth-api.cardinalapps.cloud',
    },
  },
  backups: {
    provider: InfrastructureProvider.AZURE,
    name: 'Secure Backups',
    entry: {
      dev: 'http://localhost:4046',
      prod: 'https://backups.cardinalcloud.io',
    },
  },
  intake: {
    provider: InfrastructureProvider.AZURE,
    name: 'Intake',
    entry: {
      dev: 'http://localhost:4024',
      prod: 'https://intake.cardinalcloud.io',
    },
  },
  popularity: {
    provider: InfrastructureProvider.AZURE,
    name: 'Popularity Data Pool',
    entry: {
      dev: 'http://localhost:4042',
      prod: 'https://popularity.cardinalcloud.io',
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
} as const

// Data-plane hostname for the Backups Gateway Worker. NOT a CloudEdge entry: clients never
// hardcode it — sessions return gatewayUrl at runtime; this seeds the Backup Server's config.
// On the cloud zone, not cardinalapps.host: that zone is reserved for Remote Access.
export const BACKUPS_GATEWAY_HOSTNAME = 'backups-io.cardinalcloud.io'

// Maps the shorthand and long form env names onto the topology's two environments
const resolveEnv = (mixedEnv: MixedAppEnv): TopologicalEnv | undefined => {
  if (mixedEnv === 'dev' || mixedEnv === 'development') {
    return TopologicalEnv.DEV
  } else if (mixedEnv === 'prod' || mixedEnv === 'production') {
    return TopologicalEnv.PROD
  }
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
  return CloudEdge[service].entry[resolvedEnv]
}

/**
 * Returns the URL a browser page should use for a Cardinal Cloud service. Falls back to the
 * server address for services that have no separate browser-facing one.
 */
export const getCloudServiceBrowserURL = (
  mixedEnv: MixedAppEnv,
  service: CloudService,
) => {
  const resolvedEnv = resolveEnv(mixedEnv)
  // @ts-ignore
  const app = CloudEdge[service]
  // @ts-ignore
  return (app.browserEntry ?? app.entry)[resolvedEnv]
}
