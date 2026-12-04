import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { Toaster, ToastProvider, useToast } from '@cardinalapps/branding/toast'
import type { ToastOptions } from '@cardinalapps/branding/toast'

import { useStrings } from '../../../hooks/useStrings'

import strings from './i18n'

// The app's toasts, raised anywhere below with `useToast` or `useToastWhile`. Once, round the app.
export const Toasts = ({ children }: { children?: ReactNode }) => {
  const t = useStrings(strings)

  return (
    <ToastProvider>
      {children}
      <Toaster dismissLabel={t('toasts.dismiss')} />
    </ToastProvider>
  )
}

/*
 * A toast for as long as something is so: raised once when `active` turns true, closed when it turns
 * false or the caller goes. Re-rendering while it holds raises nothing more, so a dismissed toast stays
 * dismissed until the next time it becomes true. The options are read when it is raised.
 */
export const useToastWhile = (active: boolean, options: ToastOptions & { id: string }) => {
  const toast = useToast()
  const latest = useRef(options)
  const { id } = options

  useEffect(() => {
    latest.current = options
  })

  useEffect(() => {
    if (!active) {
      return undefined
    }

    toast.add(latest.current)

    return () => toast.close(id)
  }, [active, id, toast])
}
