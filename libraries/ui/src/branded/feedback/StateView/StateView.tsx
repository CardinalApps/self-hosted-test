import { useCallback } from 'react'
import { Button } from '@cardinalapps/branding/button'
import { Spinner } from '@cardinalapps/branding/spinner'
import { Text } from '@cardinalapps/branding/text'
import type { Glyph } from '@cardinalapps/branding/icon'
import type { ReactNode } from 'react'

import { EmptyState } from '../EmptyState'
import { hausSecondary } from '../../forms/recipes'
import { useStrings } from '../../../hooks/useStrings'
import useMediaServerConnection from '../../../hooks/useMediaServerConnection'
import { useGetInstanceQuery } from '../../../store/apis/instance'

import { enter, enterFade } from '../../shell/Motion'
import { usePageError } from '../Toasts/pageErrors'

import strings from './i18n'

// What a state view says, for tests: `data-state` on the view.
export type StateKind = 'empty' | 'error' | 'forbidden' | 'unreachable' | 'not-found'

type Words = {
  title: string,
  message?: string,
  // The page's heading level for the title: 1 where the view stands for the page, 2 inside one.
  level?: 1 | 2,
  // `data-state`; by default `empty` or `error`, from `kind`.
  state?: StateKind,
  // An error's HTTP status (0 when nothing answered): the failed request's toast is left out while this says it.
  status?: number,
}

export type StateViewProps =
  | { kind: 'loading', label?: string }
  | ({ kind: 'empty', icon?: Glyph, action?: ReactNode } & Words)
  | ({ kind: 'error', onRetry?: () => void } & Words)

/*
  A page's loading, empty and error states, where its content would be: the spinner centred; the
  brand's quiet empty state; or, for an error, a headline in the display face with why underneath
  and, for an error that can pass, Retry.
*/
export const StateView = (props: StateViewProps) => {
  const t = useStrings(strings)
  usePageError(props.kind === 'error' ? props.status : undefined)

  if (props.kind === 'loading') {
    return (
      <div data-slot="state-view" data-testid="page-loading" className={`flex min-h-[50vh] flex-1 items-center justify-center ${enterFade}`} role="status">
        <Spinner label={props.label ?? t('state-view.loading')} className="text-(length:--cb-type-display-l-font-size)" />
      </div>
    )
  }

  if (props.kind === 'empty') {
    return (
      <div data-slot="state-view" data-testid="state-view" data-state={props.state ?? 'empty'} className={`flex flex-1 flex-col items-center justify-center ${enter}`}>
        <EmptyState icon={props.icon} title={props.title} action={props.action}>{props.message}</EmptyState>
      </div>
    )
  }

  return (
    <div
      data-slot="state-view"
      data-testid="state-view"
      data-state={props.state ?? 'error'}
      className={`flex max-w-[81.25rem] flex-col items-start gap-xs pt-l md:pt-xl ${enter}`}
      role="alert"
    >
      {/* Haus keeps one display line to a page, so an error inside a page that has its title is a heading. */}
      <Text step="display-m" level={props.level ?? 1} className={`m-0 text-text ${props.level === 2 ? 'haus:type-heading' : ''}`}>{props.title}</Text>
      {props.message && <p className="m-0 line-clamp-3 max-w-[60ch] font-text type-body text-text-soft">{props.message}</p>}
      {props.onRetry && (
        <Button
          intent="primary"
          size="md"
          onClick={props.onRetry}
          className={`mt-xs ${hausSecondary}`}
          data-testid="state-view-retry"
        >
          {t('state-view.retry')}
        </Button>
      )}
    </div>
  )
}

export type LoadError = {
  title: string,
  message: string,
  // Whether trying again could help: not for a refusal.
  retry: boolean,
  state: StateKind,
  status: number,
}

const statusOf = (error: unknown): number => {
  const status = (error as { status?: unknown } | null | undefined)?.status
  // RTK Query's FETCH_ERROR, TIMEOUT_ERROR and PARSING_ERROR: nothing usable came back.
  return typeof status === 'number' ? status : 0
}

/*
  Words for a failed load of `what` ("movies", "your history"), as the TV says them (its
  `reasonOf`): the server didn't answer, answered with a status, or refused this account. `detail`
  pages also name a 404. Takes an RTK Query error, or anything with a numeric `status`. Spread the
  result into a StateView: `<StateView kind="error" {...loadError(error, 'movies')} onRetry={refetch} />`.
*/
export const useLoadError = () => {
  const t = useStrings(strings)
  const { origin } = useMediaServerConnection()
  const { data: instance } = useGetInstanceQuery()
  const host = origin ? new URL(origin, window.location.href).host : window.location.host
  const server = instance?.serverName

  return useCallback((error: unknown, what: string, { detail = false }: { detail?: boolean } = {}): LoadError => {
    const status = statusOf(error)

    if (status === 403) {
      return {
        title: t('state-view.forbidden.title'),
        message: server ? t('state-view.forbidden.message', { server, what }) : t('state-view.forbidden.message-unnamed', { what }),
        retry: false,
        state: 'forbidden',
        status,
      }
    }

    if (status <= 0) {
      return { title: t('state-view.failed', { what }), message: t('state-view.unreachable', { host }), retry: true, state: 'unreachable', status }
    }

    if (status === 404 && detail) {
      return { title: t('state-view.failed', { what }), message: t('state-view.not-found'), retry: true, state: 'not-found', status }
    }

    return { title: t('state-view.failed', { what }), message: t('state-view.answered', { status }), retry: true, state: 'error', status }
  }, [t, host, server])
}
