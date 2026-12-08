import { useEffect, useRef } from 'react'
import { useSelector } from 'react-redux'
import { toastLimits, useToast } from '@cardinalapps/branding/toast'
import type { ToastOptions } from '@cardinalapps/branding/toast'

import { useAppDispatch } from '../../../hooks/useAppDispatch'
import { useStrings } from '../../../hooks/useStrings'
import { toastActions, toastSelectors } from '../../../store/slices/toast'
import type { Toast } from '../../../store/slices/toast'

import strings from './i18n'
import { pageShowsError } from './pageErrors'

const TONES: Record<NonNullable<Toast['type']>, ToastOptions['tone']> = {
  danger: 'bad',
  warning: 'warning',
  success: 'good',
}

const clip = (text: string, limit: number) => (text.length > limit ? `${text.slice(0, limit - 1).trimEnd()}…` : text)

// A trusted HTML body as the words in it: the brand's toasts take text.
const textOf = (html: string) => new DOMParser().parseFromString(html.replace(/<\/(p|div|li)>|<br\s*\/?>/gi, '$& '), 'text/html').body.textContent?.replace(/\s+/g, ' ').trim() ?? ''

export const toBrandToast = ({ toastId, title, body, trustedHtmlBody, ttl, type }: Toast): ToastOptions & { id: string } => {
  const words = body ?? (trustedHtmlBody ? textOf(trustedHtmlBody) : '')

  return {
    id: toastId,
    tone: type ? TONES[type] : 'info',
    title: clip(title, toastLimits.title),
    ...(words ? { body: clip(words, toastLimits.body) } : {}),
    ...(ttl ? { timeout: ttl } : {}),
  }
}

/*
  The store's toast for a failed request (`store/middleware/logHTTPError`): "<status> - <message>",
  or "Network Error" when nothing answered, over the request's method and path. Its status, and
  the server's message where it says more than the status's stock phrase.
*/
const HTTP_TITLE = /^(\d{3}) - (.+)$/s
const REQUEST_LINE = /^<code>[^<]*<\/code>$/
const STOCK = new Set([
  'bad request',
  'unauthorized',
  'payment required',
  'forbidden',
  'not found',
  'method not allowed',
  'not acceptable',
  'request timeout',
  'conflict',
  'gone',
  'payload too large',
  'unsupported media type',
  'unprocessable entity',
  'too many requests',
  'internal server error',
  'not implemented',
  'bad gateway',
  'service unavailable',
  'gateway timeout',
  'http exception',
])

export type HttpFailure = { status: number, message?: string }

export const httpFailure = ({ title, body, trustedHtmlBody, type }: Toast): HttpFailure | null => {
  if (type !== 'danger' || body !== undefined || (trustedHtmlBody !== undefined && !REQUEST_LINE.test(trustedHtmlBody))) {
    return null
  }

  if (title === 'Network Error') {
    return { status: 0 }
  }

  const match = HTTP_TITLE.exec(title)
  if (!match) {
    return null
  }

  const message = match[2].trim()
  const stock = STOCK.has(message.toLowerCase()) || /^cannot [a-z]+ \//i.test(message)

  return { status: Number(match[1]), ...(stock ? {} : { message }) }
}

// Long enough for the page whose request failed to put its own error on screen.
const HOLD_MS = 400
const DEFAULT_TIMEOUT_MS = 5000

/*
  Shows the store's toast queue (`toastActions.addToQueue`, raised by the store's thunks and the
  app runtime: a health error, a playback timeout, a failed save) as the brand's toasts. Each is
  taken off the queue as it is shown, and one that says the same as a toast still on screen is
  left out. A failed request's toast never shows its method or path, keeps the server's own
  message where it has one, and isn't shown at all when the page already says it couldn't load.
  Mount it once, inside `Toasts`.
*/
export const ToastQueueBridge = () => {
  const t = useStrings(strings)
  const dispatch = useAppDispatch()
  const toast = useToast()
  const queue = useSelector(toastSelectors.queue)
  const handled = useRef(new Set<string>())
  const onScreen = useRef(new Map<string, number>())

  useEffect(() => {
    const show = (options: ToastOptions & { id: string }) => {
      const key = `${options.tone}|${options.title}|${options.body ?? ''}`
      const now = Date.now()
      if ((onScreen.current.get(key) ?? 0) > now) {
        return
      }
      onScreen.current.set(key, now + (options.timeout ?? DEFAULT_TIMEOUT_MS))
      toast.add(options)
    }

    queue.forEach((queued) => {
      if (handled.current.has(queued.toastId)) {
        return
      }
      handled.current.add(queued.toastId)
      dispatch(toastActions.removeFromQueue(queued.toastId))

      const failure = httpFailure(queued)
      if (!failure) {
        show(toBrandToast(queued))
        return
      }

      const { id, tone, timeout } = toBrandToast(queued)
      const words = failure.status === 0
        ? { title: t('toasts.http.unanswered') }
        : { title: t('toasts.http.failed'), ...(failure.message ? { body: clip(failure.message, toastLimits.body) } : {}) }

      setTimeout(() => {
        if (!pageShowsError(failure.status)) {
          show({ id, tone, ...(timeout ? { timeout } : {}), ...words })
        }
      }, HOLD_MS)
    })
  }, [dispatch, queue, toast, t])

  return null
}
