import { useSelector } from 'react-redux'

import { useAppDispatch } from '../../../hooks/useAppDispatch'
import { escapeHtml } from '../../../lib/formatting/text'
import { mediaServerSelectors } from '../../../store/slices/mediaServer'
import { settingsSelectors } from '../../../store/slices/settings'
import { toastActions } from '../../../store/slices/toast'

import i18n from './i18n'

/**
 * The toast for a failed health check, with the server's answer in it: `onHealthError` for
 * `useAppRuntime`.
 */
export default function useHealthErrorToast() {
  const dispatch = useAppDispatch()
  const latestHealthResponse = useSelector(mediaServerSelectors.latestHealthResponse)
  const { lang } = useSelector(settingsSelectors.current) as unknown as { lang: string }

  return () => {
    dispatch(toastActions.addToQueue({
      type: 'danger',
      title: i18n['health.network-error.title'][lang],
      trustedHtmlBody: i18n['health.network-error.body'][lang]
        .replace('{error}', () => latestHealthResponse?.response ? `<p>${escapeHtml(latestHealthResponse.response)}</p>` : ''),
      ttl: 5000,
    }))
  }
}
