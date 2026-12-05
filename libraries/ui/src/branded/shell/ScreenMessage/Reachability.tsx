import { useCallback, useEffect } from 'react'
import { useSelector } from 'react-redux'
import { Button } from '@cardinalapps/branding/button'

import { useAppDispatch } from '../../../hooks/useAppDispatch'
import useMediaServerConnection from '../../../hooks/useMediaServerConnection'
import { useStrings } from '../../../hooks/useStrings'
import { baseMediaServerApi } from '../../../store/apis/baseMediaServerApi'
import { useGetInstanceQuery } from '../../../store/apis/instance'
import type { RootState } from '../../../store'
import { mediaServerSelectors } from '../../../store/slices/mediaServer'
import healthCheck from '../../../store/slices/mediaServer/thunks/healthCheck'

import strings from './i18n'
import { ScreenMessage, ScreenTitle } from './ScreenMessage'

// Any request to the server that got no answer at all, as opposed to an answer that was an error.
const selectUnanswered = (state: RootState) => Object.values(state[baseMediaServerApi.reducerPath].queries)
  .some((query) => query?.status === 'rejected' && (query.error as { status?: unknown } | undefined)?.status === 'FETCH_ERROR')

/*
  Whether the Media Server answers. The health check decides; a request that got no answer asks it
  again, so a server that goes away mid-session is noticed by the first page that misses it.
  Retry asks again, and once the server answers, every query on screen is fetched afresh.
*/
export const useReachability = () => {
  const dispatch = useAppDispatch()
  const health = useSelector(mediaServerSelectors.health)
  const checking = useSelector(mediaServerSelectors.loading)
  const unanswered = useSelector(selectUnanswered)

  useEffect(() => {
    if (unanswered) {
      dispatch(healthCheck())
    }
  }, [dispatch, unanswered])

  const retry = useCallback(async () => {
    const result = await dispatch(healthCheck())
    if (healthCheck.fulfilled.match(result)) {
      dispatch(baseMediaServerApi.util.resetApiState())
    }
  }, [dispatch])

  return { unreachable: health === 'error', checking, retry }
}

export type ServerUnreachableProps = {
  serverName?: string,
  checking: boolean,
  onRetry: () => void,
  // Only where there is another server to go to: the Cardinal-hosted build.
  onSwitchServer?: () => void,
  // The title's type step, as `type-*` utilities; Theater's display step when left out.
  titleClass?: string,
}

// Over the whole app while the server doesn't answer: what was tried, Retry and Switch server.
export const ServerUnreachable = ({ serverName, checking, onRetry, onSwitchServer, titleClass }: ServerUnreachableProps) => {
  const t = useStrings(strings)
  const { origin } = useMediaServerConnection()
  const { data: instance } = useGetInstanceQuery()
  const name = serverName || instance?.serverName || t('unreachable.server-unnamed')
  const url = origin ?? window.location.origin

  return (
    <ScreenMessage testId="server-unreachable">
      <ScreenTitle className={titleClass}>{t('unreachable.title', { name })}</ScreenTitle>
      <p className="m-0 max-w-[60ch] font-text text-(length:--cb-type-title-font-size) leading-[1.25] text-text-body">{t('unreachable.message')}</p>
      <p className="m-0 type-body text-text-soft">{t('unreachable.tried', { url })}</p>
      <div className="mt-s flex flex-wrap gap-s">
        <Button intent="primary" size="lg" onClick={onRetry} disabled={checking} data-testid="unreachable-retry">{t('unreachable.retry')}</Button>
        {onSwitchServer && (
          <Button intent="secondary" size="lg" onClick={onSwitchServer} data-testid="unreachable-switch-server">{t('unreachable.switch-server')}</Button>
        )}
      </div>
      <p className="m-0 min-h-[1lh] font-text text-(length:--cb-type-title-font-size) leading-[1.25] text-text-soft" role="status">{checking ? t('unreachable.retrying') : ''}</p>
    </ScreenMessage>
  )
}
