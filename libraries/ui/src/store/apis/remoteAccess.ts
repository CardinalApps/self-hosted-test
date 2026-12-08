import queryParams from '../../lib/net/queryParams'
import { isServiceAccessRefusal } from '../../lib/auth/serviceAccess'

import { baseMediaServerApi } from './baseMediaServerApi'

/* Mirrors the Media Server's connect SDK. `not_approved` and `suspended` are the cloud's access
   gates: the server keeps retrying on its own, so neither is a dead end the user has to clear. */
export type ConnectionState =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'auth_failed'
  | 'not_approved'
  | 'suspended'

export type HttpsListenerStatus = {
  state: 'stopped' | 'running' | 'error',
  port: number | null,
  certExpiresAt: string | null,
  lastError: string | null,
}

/* `none` is Remote Access being off, or a server that has not registered yet. A server on a build
   from before this field existed sends no certificate at all, which is not the same as `none`. */
export type CertificateState = 'none' | 'pending' | 'live' | 'failed'

export type CertificateStatus = {
  state: CertificateState,
  reason: string | null,
  retryAt: string | null,
  expiresAt: string | null,
}

export type ConnectStatus = {
  enabled: boolean,
  state: ConnectionState,
  hostname: string | null,
  vanityHostname: string | null,
  signingKeyFingerprint: string | null,
  tokenExpiresAt: string | null,
  publicPort: number | null,
  directUrl: string | null,
  relayUrl: string | null,
  https: HttpsListenerStatus,
  // Absent on a Media Server that predates the field; `connectDisplay` reads the listener instead
  certificate?: CertificateStatus,
}

export type ConnectDisplayState = 'connected' | 'relay_only' | 'disconnected'

export type ConnectDisplay = {
  state: ConnectDisplayState,
  certificate: CertificateState,
  reason: string | null,
  retryAt: string | null,
}

export type PortMapperState = 'disabled' | 'not_attempted' | 'active' | 'failed'
export type PortMapperFailureReason = 'port_conflict' | 'no_gateway' | 'docker_bridge' | 'unknown'

export type PortMapperStatus = {
  state: PortMapperState,
  reason?: PortMapperFailureReason,
  externalIp?: string | null,
  externalPort?: number,
  internalPort?: number,
  leaseExpiresAt?: string,
  lastAttemptAt?: string,
}

export type CorsOriginType = {
  corsOriginId: string,
  origin: string,
  addedByUserId?: string,
}

// `pending` means the name is claimed but no certificate covers it yet, so it is not dialable
export type VanityState = 'pending' | 'live' | 'failed'

export type VanityStatus = {
  labels: string[],
  primary: string | null,
  state: VanityState | null,
}

export type VanityAvailability = {
  name: string,
  available: boolean,
  reason?: string,
}

/* `not_available` is the media server's own refusal (Remote Access off, or no cloud credential);
   every other code is the Remote Access Server's, passed through untouched. */
export type VanityErrorCode =
  | 'invalid_name'
  | 'name_unavailable'
  | 'label_limit_reached'
  | 'rename_cooldown'
  | 'cert_unavailable'
  | 'vanity_disabled'
  | 'not_available'
  | 'unknown'

export type VanityError = {
  status: number | null,
  code: VanityErrorCode,
  limit?: number,
  retryAfterSeconds?: number,
}

const VANITY_ERROR_CODES: VanityErrorCode[] = [
  'invalid_name',
  'name_unavailable',
  'label_limit_reached',
  'rename_cooldown',
  'cert_unavailable',
  'vanity_disabled',
]

/*
 * Reads a vanity refusal out of an RTK Query error. The 400 is Nest's own, so its body carries no
 * vanity code at all and its `error` field is the HTTP status text — which is why the body is only
 * trusted when it names a code this API actually defines.
 */
export function parseVanityError(error: unknown): VanityError {
  const status = (error as { status?: unknown })?.status
  const httpStatus = typeof status === 'number' ? status : null
  const data = (error as { data?: unknown })?.data as Record<string, unknown> | undefined
  const code = typeof data?.error === 'string' ? data.error : null

  if (code && (VANITY_ERROR_CODES as string[]).includes(code)) {
    return {
      status: httpStatus,
      code: code as VanityErrorCode,
      ...(typeof data?.limit === 'number' ? { limit: data.limit } : {}),
      ...(typeof data?.retryAfterSeconds === 'number' ? { retryAfterSeconds: data.retryAfterSeconds } : {}),
    }
  }

  if (httpStatus === 400) {
    return { status: httpStatus, code: 'not_available' }
  }

  return { status: httpStatus, code: 'unknown' }
}

// A running listener is an older server's only proof of a certificate, and a stopped one its only wait
function certificateState(status: ConnectStatus): CertificateState {
  if (status.certificate) {
    return status.certificate.state
  }

  return status.https.state === 'running' ? 'live' : 'pending'
}

/*
 * What the connection is actually worth to an app. A connected control channel is not the whole
 * answer: without a live certificate nothing can dial the server directly, so it is reachable only
 * through the relay and has no direct URL to offer. The certificate's own reason and retry time ride
 * along, because relay-only is the one state a user is owed an explanation for.
 */
/* The Media Server passes Cardinal Cloud's refusals of an enable or disable through with a message
   meant for the owner. A refusal for want of access is the queue entry, which is a wait and has
   nothing to say. */
export function connectRefusalMessage(error: unknown): string | null {
  if (isServiceAccessRefusal(error)) {
    return null
  }

  const message = (error as { data?: { message?: unknown } } | undefined)?.data?.message

  return typeof message === 'string' && message ? message : null
}

export function connectDisplay(status: ConnectStatus | undefined): ConnectDisplay {
  if (!status) {
    return { state: 'disconnected', certificate: 'none', reason: null, retryAt: null }
  }

  const certificate = certificateState(status)
  const carried = {
    certificate,
    reason: status.certificate?.reason ?? null,
    retryAt: status.certificate?.retryAt ?? null,
  }

  if (status.state !== 'connected') {
    return { state: 'disconnected', ...carried }
  }

  if (certificate === 'pending' || certificate === 'failed') {
    return { state: 'relay_only', ...carried }
  }

  return { state: certificate === 'live' ? 'connected' : 'disconnected', ...carried }
}

/*
 * The two names a server answers to, as URLs. Both are rebuilt from `directUrl` rather than from
 * the hostnames alone: it is the only field carrying the port the cloud actually reached this
 * server on, and it swaps itself to the vanity name as soon as one goes live.
 */
export function connectUrls(
  status: ConnectStatus | undefined,
  vanityLabel: string | null,
): { assigned: string | null, vanity: string | null } {
  if (!status?.directUrl || !status.hostname) {
    return { assigned: null, vanity: null }
  }

  const zone = status.hostname.split('.').slice(1).join('.')
  const vanityHostname = status.vanityHostname ?? (vanityLabel && zone ? `${vanityLabel}.${zone}` : null)

  return {
    assigned: withHostname(status.directUrl, status.hostname),
    vanity: withHostname(status.directUrl, vanityHostname),
  }
}

function withHostname(url: string, hostname: string | null): string | null {
  if (!hostname) {
    return null
  }

  try {
    const parsed = new URL(url)
    parsed.hostname = hostname
    return parsed.origin
  } catch {
    return null
  }
}

export const remoteAccessApi = baseMediaServerApi
  .enhanceEndpoints({
    addTagTypes: ['RemoteAccess.Status', 'RemoteAccess.PortMapper', 'RemoteAccess.CorsOrigins', 'RemoteAccess.Vanity'],
  })
  .injectEndpoints({
    endpoints: (builder) => ({
      getConnectStatus: builder.query<ConnectStatus, void>({
        query: () => queryParams('/connect/status'),
        providesTags: ['RemoteAccess.Status'],
      }),

      /* Enabling mints a cloud credential, so it needs the cloud JWT. It rides along
         automatically as the CardinalTolkien header whenever the user is logged into the cloud. */
      enableRemoteAccess: builder.mutation<ConnectStatus, void>({
        query: () => ({
          url: '/connect/enable',
          method: 'POST',
        }),
        invalidatesTags: ['RemoteAccess.Status', 'RemoteAccess.PortMapper'],
      }),

      disableRemoteAccess: builder.mutation<ConnectStatus, void>({
        query: () => ({
          url: '/connect/disable',
          method: 'POST',
        }),
        invalidatesTags: ['RemoteAccess.Status', 'RemoteAccess.PortMapper'],
      }),

      getPortMapperStatus: builder.query<PortMapperStatus, void>({
        query: () => queryParams('/port-mapper/status'),
        providesTags: ['RemoteAccess.PortMapper'],
      }),

      updatePortMapperSettings: builder.mutation<PortMapperStatus, { enabled: boolean }>({
        query: (body) => ({
          url: '/port-mapper/settings',
          method: 'PUT',
          body,
        }),
        invalidatesTags: ['RemoteAccess.PortMapper'],
      }),

      getCorsOrigins: builder.query<CorsOriginType[], void>({
        query: () => queryParams('/cors-origins'),
        providesTags: ['RemoteAccess.CorsOrigins'],
      }),

      addCorsOrigin: builder.mutation<CorsOriginType, { origin: string }>({
        query: (body) => ({
          url: '/cors-origins',
          method: 'POST',
          body,
        }),
        invalidatesTags: ['RemoteAccess.CorsOrigins'],
      }),

      deleteCorsOrigin: builder.mutation<void, string>({
        query: (corsOriginId) => ({
          url: `/cors-origins/${corsOriginId}`,
          method: 'DELETE',
        }),
        invalidatesTags: ['RemoteAccess.CorsOrigins'],
      }),

      getVanity: builder.query<VanityStatus, void>({
        query: () => queryParams('/connect/vanity'),
        providesTags: ['RemoteAccess.Vanity'],
      }),

      // Cached per name, so retyping a name already probed answers without another round trip
      getVanityAvailability: builder.query<VanityAvailability, string>({
        query: (name) => queryParams('/connect/vanity/availability', { name }),
      }),

      /* Both writes move the hostname the direct URL is built from, so the connect status is stale
         the moment they land. */
      setVanity: builder.mutation<VanityStatus, { name: string }>({
        query: (body) => ({
          url: '/connect/vanity',
          method: 'PUT',
          body,
        }),
        invalidatesTags: ['RemoteAccess.Vanity', 'RemoteAccess.Status'],
      }),

      releaseVanity: builder.mutation<VanityStatus, string>({
        query: (name) => ({
          url: queryParams('/connect/vanity', { name }),
          method: 'DELETE',
        }),
        invalidatesTags: ['RemoteAccess.Vanity', 'RemoteAccess.Status'],
      }),
    }),
  })

export const {
  useGetConnectStatusQuery,
  useEnableRemoteAccessMutation,
  useDisableRemoteAccessMutation,
  useGetPortMapperStatusQuery,
  useUpdatePortMapperSettingsMutation,
  useGetCorsOriginsQuery,
  useAddCorsOriginMutation,
  useDeleteCorsOriginMutation,
  useGetVanityQuery,
  useGetVanityAvailabilityQuery,
  useSetVanityMutation,
  useReleaseVanityMutation,
} = remoteAccessApi
