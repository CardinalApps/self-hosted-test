import { useEffect } from 'react'
import { useSelector } from 'react-redux'
import { toastLimits, useToast } from '@cardinalapps/branding/toast'
import type { ToastOptions } from '@cardinalapps/branding/toast'

import { useAppDispatch } from '../../../hooks/useAppDispatch'
import { toastActions, toastSelectors } from '../../../store/slices/toast'
import type { Toast } from '../../../store/slices/toast'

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
  Shows the store's toast queue (`toastActions.addToQueue`, raised by the store's thunks and the
  app runtime: a health error, a playback timeout, a failed save) as the brand's toasts. Each is
  taken off the queue as it is shown. Mount it once, inside `Toasts`.
*/
export const ToastQueueBridge = () => {
  const dispatch = useAppDispatch()
  const toast = useToast()
  const queue = useSelector(toastSelectors.queue)

  useEffect(() => {
    queue.forEach((queued) => {
      toast.add(toBrandToast(queued))
      dispatch(toastActions.removeFromQueue(queued.toastId))
    })
  }, [dispatch, queue, toast])

  return null
}
