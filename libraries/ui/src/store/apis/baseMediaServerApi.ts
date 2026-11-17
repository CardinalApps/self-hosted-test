import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react"
import type { BaseQueryFn, FetchArgs, FetchBaseQueryError, FetchBaseQueryMeta } from "@reduxjs/toolkit/query"
import { mediaServerAPI } from "@cardinalapps/topology/src/media-server/edge/mediaServerAPI"
import { MEDIA_SERVER_HOST } from "../../../env"
import { prepareRTKQueryHeaders } from "../../lib/mediaServer/prepareRTKQueryHeaders"
import { runTokenRefresh } from "../../lib/mediaServer/mediaServerAPI"
import { getJWT, isJwtExpiringSoon, JWT_TYPE } from "../../lib/auth/jwt"
import { settingsSelectors } from "../slices/settings"
import { fullLogout } from "../../components/features/AppBase/middleware/handle401"
import { resetForGoneUser } from "../../components/features/AppBase/middleware/handle410"
import { cloudLogout, isCloudTokenRequired } from "../../lib/auth/cloudSession"
import type { RootState } from "../index"

/*
 * fetchBaseQuery bakes its baseUrl in at construction, but the origin is not always known when
 * this module is evaluated: a Cardinal-hosted build only learns which Media Server to talk to
 * once the user has signed in and picked one, and can switch to another one mid-session. The
 * query is therefore rebuilt whenever the origin changes rather than captured once.
 */
let currentHost: string | null = null
let currentBaseQuery: ReturnType<typeof fetchBaseQuery> | null = null

const rawBaseQuery: ReturnType<typeof fetchBaseQuery> = (args, api, extraOptions) => {
  if (!currentBaseQuery || currentHost !== MEDIA_SERVER_HOST) {
    currentHost = MEDIA_SERVER_HOST
    currentBaseQuery = fetchBaseQuery({
      baseUrl: `${MEDIA_SERVER_HOST}/api/v1`,
      prepareHeaders: prepareRTKQueryHeaders,
      fetchFn: mediaServerAPI,
    })
  }

  return currentBaseQuery(args, api, extraOptions)
}

/*
 * Mirrors mediaServerAPI's token handling, which RTK Query requests bypass: refresh the access
 * token just before it expires, and when the server answers 401 anyway, refresh it and retry the
 * request once. Refreshes go through mediaServerAPI's shared in-flight mutex, so a burst of queries
 * waking up with a stale token triggers a single refresh, shared with any concurrent mediaServerAPI
 * call or SSE reconnect. If the refresh itself fails the session is unrecoverable — full logout.
 * A 410 (the token's user no longer exists, e.g. after a factory reset) resets the app the same
 * way the mediaServerAPI middleware does.
 */
/* An endpoint whose callers render their own failures declares `extraOptions: { quiet: true }`.
   Its failures carry `quiet` in their meta, which the toast middleware reads. */
export type QuietExtraOptions = { quiet?: boolean }

export type BaseQueryMeta = FetchBaseQueryMeta & { quiet?: boolean }

export const baseQueryWithReauth: BaseQueryFn<
  string | FetchArgs,
  unknown,
  FetchBaseQueryError,
  QuietExtraOptions,
  BaseQueryMeta
> = async (args, api, extraOptions) => {
  const token = getJWT(JWT_TYPE.MEDIA_SERVER_USER)

  if (token && isJwtExpiringSoon(token, 10)) {
    await runTokenRefresh()?.catch(() => null)
  }

  let result = await rawBaseQuery(args, api, extraOptions)

  if (result.error?.status === 401) {
    const refresh = runTokenRefresh()

    if (refresh) {
      const serverErrorMessage = result.meta?.response?.headers.get('Cardinal-Extra-Message')

      try {
        await refresh
        result = await rawBaseQuery(args, api, extraOptions)
      } catch (error) {
        /* A refresh the Media Server turned down for want of a cloud tolkien takes the Cardinal
           sign-in with it: for a cloud-linked account that credential is the identity, so the
           session is over. A local-only failure leaves the Cardinal account signed in. */
        if (isCloudTokenRequired(error)) {
          cloudLogout(api.dispatch)
        }

        const { lang } = settingsSelectors.current(api.getState() as RootState) as { lang?: string }
        fullLogout(api.dispatch, lang, serverErrorMessage)
      }
    }
  }

  if (result.error?.status === 410) {
    const { lang } = settingsSelectors.current(api.getState() as RootState) as { lang?: string }
    resetForGoneUser(api.dispatch, lang)
  }

  if (result.error && extraOptions?.quiet) {
    return { ...result, meta: { ...result.meta, quiet: true } as BaseQueryMeta }
  }

  return result
}

export const baseMediaServerApi = createApi({
  reducerPath: 'api',
  refetchOnMountOrArgChange: true,
  baseQuery: baseQueryWithReauth,
  endpoints: () => ({}),
})
