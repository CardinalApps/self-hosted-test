import { useCallback, useEffect } from 'react'
import { useSelector } from 'react-redux'
import { Button } from '@cardinalapps/branding/button'
import { Text } from '@cardinalapps/branding/text'
import { useAppDispatch } from '@cardinalapps/ui/src/hooks/useAppDispatch'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import useMediaServerConnection from '@cardinalapps/ui/src/hooks/useMediaServerConnection'
import { baseMediaServerApi } from '@cardinalapps/ui/src/store/apis/baseMediaServerApi'
import { useGetInstanceQuery } from '@cardinalapps/ui/src/store/apis/instance'
import { mediaServerSelectors } from '@cardinalapps/ui/src/store/slices/mediaServer'
import healthCheck from '@cardinalapps/ui/src/store/slices/mediaServer/thunks/healthCheck'
import type { RootState } from '@cardinalapps/ui/src/store'

import strings from '../i18n'
import ScreenMessage from './ScreenMessage'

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
}

// Over the whole app while the server doesn't answer: what was tried, Retry and Switch server.
export const ServerUnreachable = ({ serverName, checking, onRetry, onSwitchServer }: ServerUnreachableProps) => {
  const t = useStrings(strings)
  const { origin } = useMediaServerConnection()
  const { data: instance } = useGetInstanceQuery()
  const name = serverName || instance?.serverName || t('branded.unreachable.server-unnamed')
  const url = origin ?? window.location.origin

  return (
    <ScreenMessage testId="server-unreachable">
      <Text step="display-xl" level={1} className="m-0 text-text">{t('branded.unreachable.title', { name })}</Text>
      <p className="m-0 max-w-[60ch] font-text text-(length:--cb-type-title-font-size) leading-[1.25] text-text-body">{t('branded.unreachable.message')}</p>
      <p className="m-0 type-body text-text-soft">{t('branded.unreachable.tried', { url })}</p>
      <div className="mt-s flex flex-wrap gap-s">
        <Button intent="primary" size="lg" onClick={onRetry} disabled={checking} data-testid="unreachable-retry">{t('branded.unreachable.retry')}</Button>
        {onSwitchServer && (
          <Button intent="secondary" size="lg" onClick={onSwitchServer} data-testid="unreachable-switch-server">{t('branded.user-menu.switch-server')}</Button>
        )}
      </div>
      <p className="m-0 min-h-[1lh] font-text text-(length:--cb-type-title-font-size) leading-[1.25] text-text-soft" role="status">{checking ? t('branded.unreachable.retrying') : ''}</p>
    </ScreenMessage>
  )
}
