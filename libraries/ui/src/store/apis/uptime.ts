import queryParams from '../../lib/net/queryParams'
import { isServiceAccessRefusal, SERVICE_ACCESS_REQUIRED_CODE } from '../../lib/auth/serviceAccess'

import { baseMediaServerApi } from './baseMediaServerApi'

/*
 * Display data only — the switch keeps reading the settings slice. Turning Uptime on and off is
 * done by these endpoints rather than by a settings write, because the Media Server mints and
 * revokes a cloud credential in the same breath and flips the setting itself once that lands.
 */

/* Mirrors the Media Server's uptime module. Hand-mirrored rather than imported, the same way this
   package mirrors the backup module and the connect SDK. */
export type UptimeLastError = {
  at: string,
  message: string,
}

export type UptimeStatusView = {
  enabled: boolean,
  credential: boolean,
  /* On, with nothing to check in with. The server cannot mint the credential itself, so this is the
     card's cue to finish the enable once the account's grant comes through. */
  awaitingAccess: boolean,
  lastAcknowledgedAt: string | null,
  lastError: UptimeLastError | null,
  nextPingAt: string | null,
  pingIntervalSeconds: number,
  gracePeriodSeconds: number,
  recoveryEmail: boolean,
  tokenExpiresAt: string | null,
}

/* Turning it off succeeds even when the cloud cannot be reached. Whatever could not be said travels
   back as a warning: this server is off either way, but Cardinal may not know yet. */
export type UptimeDisableResult = UptimeStatusView & {
  warnings: string[],
}

/*
 * `service_access_required` is the cloud IDP's, reaching the browser as the Media Server's own 403.
 * `unknown` covers everything else, including the 500 the Media Server folds an unreachable cloud
 * into.
 */
export type UptimeErrorCode = 'service_access_required' | 'unknown'

export type UptimeErrorInfo = {
  status: number | null,
  code: UptimeErrorCode,
  /* The cloud's own words, passed through by the controller. Preferred over anything this app
     could write, because only the cloud knows which of its refusals this was. */
  message: string | null,
}

/*
 * Reads a refusal out of an RTK Query error. Only the 403 carries a code the card branches on; the
 * body's `message` is trusted on its own because the controller forwards the cloud's text verbatim
 * and Nest's own error bodies carry a message too.
 */
export function parseUptimeError(error: unknown): UptimeErrorInfo {
  const status = (error as { status?: unknown })?.status
  const httpStatus = typeof status === 'number' ? status : null
  const data = (error as { data?: unknown })?.data
  const body = data && typeof data === 'object' ? data as Record<string, unknown> : undefined

  const message = typeof body?.message === 'string' ? body.message : null

  const refused = body?.code === SERVICE_ACCESS_REQUIRED_CODE || isServiceAccessRefusal(error)

  return {
    status: httpStatus,
    code: refused ? SERVICE_ACCESS_REQUIRED_CODE : 'unknown',
    message,
  }
}

export const uptimeApi = baseMediaServerApi
  .enhanceEndpoints({
    addTagTypes: ['Uptime.Status'],
  })
  .injectEndpoints({
    endpoints: (builder) => ({
      getUptimeStatus: builder.query<UptimeStatusView, void>({
        query: () => queryParams('/uptime/status'),
        providesTags: ['Uptime.Status'],
      }),

      /* Turning it on mints this server's Uptime credential with the admin's cloud account, so it
         needs the cloud JWT. It rides along automatically as the CardinalTolkien header whenever
         the user is logged into the cloud. */
      enableUptime: builder.mutation<UptimeStatusView, void>({
        query: () => ({
          url: '/uptime/enable',
          method: 'POST',
        }),
        invalidatesTags: ['Uptime.Status'],
      }),

      /* The same header revokes the credential on the way out. Without it the server still stops
         checking in and still tells the cloud the silence is deliberate. */
      disableUptime: builder.mutation<UptimeDisableResult, void>({
        query: () => ({
          url: '/uptime/disable',
          method: 'POST',
        }),
        invalidatesTags: ['Uptime.Status'],
      }),

      /* Sends one check-in with the credential the server already holds, so no cloud login is
         involved. The server's own schedule is untouched: this brings a check-in forward rather
         than moving the next one. */
      checkInNow: builder.mutation<UptimeStatusView, void>({
        query: () => ({
          url: '/uptime/check-in',
          method: 'POST',
        }),
        invalidatesTags: ['Uptime.Status'],
      }),
    }),
  })

export const {
  useGetUptimeStatusQuery,
  useEnableUptimeMutation,
  useDisableUptimeMutation,
  useCheckInNowMutation,
} = uptimeApi
