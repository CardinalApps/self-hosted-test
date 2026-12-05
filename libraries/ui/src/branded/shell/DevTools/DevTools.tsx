import { useSelector } from 'react-redux'
import { useLocation, useNavigate } from 'react-router-dom'
import { Button } from '@cardinalapps/branding/button'
import { Input } from '@cardinalapps/branding/input'
import { Select } from '@cardinalapps/branding/select'

import appBaseStrings from '../../../components/features/AppBase/i18n'
import useDevTools, { DEV_TOOLS_ROUTES } from '../../../components/features/AppBase/useDevTools'
import { useStrings } from '../../../hooks/useStrings'
import { settingsSelectors } from '../../../store/slices/settings'

import { focusRing } from '../Layout'

const ROUTES = DEV_TOOLS_ROUTES.map((route) => ({ value: route, label: route }))

const Panel = () => {
  const t = useStrings(appBaseStrings)
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const tools = useDevTools()

  return (
    <details
      open
      data-testid="developer-tools"
      className="developer-tools fixed start-s bottom-[calc(var(--shell-tabs,0px)+var(--shell-player,0px)+var(--cb-space-s))] z-(--layer-panel) flex max-h-[70dvh] w-[min(22rem,calc(100vw-2*var(--cb-space-s)))] flex-col overflow-y-auto border-solid border-(length:--cb-rule-row) border-rule bg-surface-raised text-text"
    >
      <summary className={`cursor-pointer px-s py-xs type-label text-label ${focusRing}`}>{t('dev-tools.title')}</summary>
      <div className="flex flex-col gap-s px-s pb-s type-body-s text-text-body">
        <dl className="m-0 grid grid-cols-[1fr_auto] gap-x-s gap-y-2xs">
          <dt className="text-text-soft">{t('dev-tools.current-route')}</dt>
          <dd className="m-0 text-text" data-testid="developer-tools-route">{pathname}</dd>
          <dt className="text-text-soft">{t('dev-tools.home-server-user-logged-in')}</dt>
          <dd className="m-0 text-text">{String(tools.mediaServerUserLoggedIn)}</dd>
          <dt className="text-text-soft">{t('dev-tools.cloud-user-logged-in')}</dt>
          <dd className="m-0 text-text">{String(tools.cloudUserLoggedIn)}</dd>
        </dl>
        <Select label={t('dev-tools.go-to').trim()} options={ROUTES} onValueChange={(route) => { if (route) navigate(route) }} />
        <form
          className="flex flex-col gap-xs"
          onSubmit={(event) => {
            event.preventDefault()
            tools.dispatchTypedAction()
          }}
        >
          <Input label={t('dev-tools.dispatch.label')} value={tools.typedAction} onChange={(event) => tools.setTypedAction(event.target.value)} />
          <Button type="submit" intent="secondary" size="sm" className="self-start" data-testid="developer-tools-dispatch">{t('dev-tools.dispatch.button')}</Button>
        </form>
        <p className="m-0 text-text-soft">{t('dev-tools.tolkien.warning')}</p>
        <div className="flex flex-wrap gap-xs">
          <Button intent="ghost" size="sm" onClick={() => { void tools.copyLocalToken() }}>{t('dev-tools.copy-local-tolkien.button')}</Button>
          <Button intent="ghost" size="sm" onClick={() => { void tools.copyCloudToken() }}>{t('dev-tools.copy-cloud-tolkien.button')}</Button>
          <Button intent="ghost" size="sm" onClick={() => { void tools.refreshLocalToken() }}>{t('dev-tools.refresh-tolkien.button')}</Button>
          <Button intent="ghost" size="sm" onClick={() => { void tools.refreshCloudToken() }}>{t('dev-tools.refresh-cloud-tolkien.button')}</Button>
          <Button intent="ghost" size="sm" onClick={tools.reset}>{t('dev-tools.reset.button')}</Button>
        </div>
      </div>
    </details>
  )
}

/*
  The legacy app's developer tools (`useDevTools`), while the `developer_mode` setting is on: where
  the app is and who is signed in, a way to another route, a Redux action typed as JSON and
  dispatched, the JWTs, forced token refreshes and a reset. A panel of its own at the start
  corner, above the player and clear of the playback sidebar, that folds to its title.
*/
export const DevTools = ({ initiallyOn = false }: { initiallyOn?: boolean }) => {
  const { developer_mode: on = initiallyOn } = useSelector(settingsSelectors.current) as { developer_mode?: boolean }

  return on ? <Panel /> : null
}
