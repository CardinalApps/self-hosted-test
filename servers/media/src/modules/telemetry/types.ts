import { CardinalApp } from '../../utils/apps'

// A batch larger than this is truncated rather than rejected, so a client that
// over-collects still gets a 202 and simply loses the tail
export const MAX_EVENTS_PER_REQUEST = 50

/**
 * Events this server raises about itself. Events raised by client apps arrive
 * over the local ingest endpoint and keep whichever type the client sent.
 */
export enum TelemetryEventType {
  TELEMETRY_ENABLED = 'installation.telemetry_enabled',
  ERROR = 'error',
}

/**
 * The dimensions of the daily census. Every value is drawn from a fixed set,
 * so a rare combination cannot become an effective fingerprint.
 */
export enum CensusDimension {
  MEDIA_SERVER_VERSION = 'media_server_version',
  DATABASE = 'database',
  DEPLOYMENT = 'deployment',
  OS_FAMILY = 'os_family',
  GUEST_ACCOUNT = 'guest_account',
  LOCAL_ONLY_USERS = 'local_only_users',
  CLOUD_LINKED_USERS = 'cloud_linked_users',
  REQUEST_DURATION = 'request_duration',
}

export enum DatabaseKind {
  SQLITE = 'sqlite',
  POSTGRES = 'postgres',
}

export enum DeploymentKind {
  DOCKER = 'docker',
  BINARY = 'binary',
  SOURCE = 'source',
}

export enum OSFamily {
  LINUX = 'linux',
  DARWIN = 'darwin',
  WINDOWS = 'windows',
  OTHER = 'other',
}

export enum GuestAccountState {
  ENABLED = 'enabled',
  DISABLED = 'disabled',
  ABSENT = 'absent',
}

export enum CountBucket {
  ZERO = '0',
  ONE = '1',
  TWO_TO_FIVE = '2-5',
  SIX_TO_TWENTY = '6-20',
  TWENTY_ONE_PLUS = '21+',
}

export enum DurationBucket {
  UNDER_100MS = '<100ms',
  UNDER_500MS = '100-500ms',
  UNDER_2S = '500ms-2s',
  UNDER_10S = '2-10s',
  OVER_10S = '10s+',
}

export type TelemetryPropValue = string | number | boolean

export type TelemetryEvent = {
  type: string,
  app?: CardinalApp,
  props?: Record<string, TelemetryPropValue>,
}

export type CensusDimensions = Partial<Record<CensusDimension, string>>

export type CensusPayload = {
  dimensions: CensusDimensions,
  counters: Partial<Record<CensusDimension, Record<string, number>>>,
}
