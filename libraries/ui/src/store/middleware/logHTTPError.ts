import { createListenerMiddleware, isRejectedWithValue } from '@reduxjs/toolkit'
import type { UnknownAction } from '@reduxjs/toolkit'
import { toastActions } from '../slices/toast'
import { isServiceAccessRefusal } from '../../lib/auth/serviceAccess'
import { escapeHtml } from '../../lib/formatting/text'

const logHTTPErrorMiddleware = createListenerMiddleware()

type ApiErrorPayload = {
  data: {
    message: string,
    statusCode: number,
  }
}

// Which API failures are worth a toast of their own
export const shouldToastHTTPError = (action: unknown): boolean => {
  if (!isRejectedWithValue(action as UnknownAction)) return false

  const payload = (action as { payload?: unknown }).payload

  // 401s are handled by the reauth base query; no toast needed
  if ((payload as ApiErrorPayload)?.data?.statusCode === 401) return false

  /* The server can mark a refusal as a capability answer rather than a fault — `Cardinal-Toast:
     none` — and the feature's own UI renders it. Anything the server flags this way stays quiet. */
  const meta = (action as { meta?: { arg?: { quiet?: boolean }, baseQueryMeta?: { quiet?: boolean, response?: { headers?: Headers } } } }).meta
  if (meta?.baseQueryMeta?.response?.headers?.get?.('Cardinal-Toast') === 'none') return false

  // The client-side counterpart: an endpoint declared quiet, whose callers render their own failures
  if (meta?.baseQueryMeta?.quiet) return false

  // And a thunk's: one dispatched with `quiet` reports its failure on its caller's own screen
  if (meta?.arg && typeof meta.arg === 'object' && meta.arg.quiet === true) return false

  /* A cloud service access refusal is not a fault: the request has already been queued, and the
     card that made the call says so in place of an error. */
  return !isServiceAccessRefusal(payload)
}

/* A request that never left the browser — a network failure, or one the browser refused under CORS
   or a permission — carries no request in its meta, and Firefox reports that as a thrown TypeError
   from the URL constructor. The toast then names the error alone. */
export const requestPathname = (url: unknown): string | null => {
  if (typeof url !== 'string' || url === '') return null

  try {
    return new URL(url).pathname
  } catch {
    return null
  }
}

/**
 * Automatically dispatches toasts with error messages from the API.
 */
logHTTPErrorMiddleware.startListening({
  predicate: (action) => shouldToastHTTPError(action),
  effect: async (action, store) => {
    const error = action.payload as ApiErrorPayload

    // @ts-expect-error
    const queryMeta = action?.meta?.baseQueryMeta
    const path = requestPathname(queryMeta?.request?.url)

    const title = error?.data?.message
      ? `${error?.data?.statusCode} - ${error?.data?.message}`
      : 'Network Error'

    const trustedHtmlBody = queryMeta && path
      ? `<code>${escapeHtml(queryMeta?.request?.method)} ${escapeHtml(path)}</code>`
      : undefined

    store.dispatch(toastActions.addToQueue({
      type: 'danger',
      title: title,
      trustedHtmlBody,
      ttl: 8000,
    }))
  },
})

export default logHTTPErrorMiddleware
