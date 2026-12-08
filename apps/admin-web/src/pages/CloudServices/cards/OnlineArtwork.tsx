import { useState } from 'react'
import { useSelector } from 'react-redux'

import CardGrid from '@cardinalapps/ui/src/components/layout/CardGrid'
import Icon from '@cardinalapps/ui/src/components/typography/Icon'
import H5 from '@cardinalapps/ui/src/components/typography/H5'
import P from '@cardinalapps/ui/src/components/typography/P'
import WrittenText from '@cardinalapps/ui/src/components/typography/WrittenText'
import ToggleSwitch from '@cardinalapps/ui/src/components/forms/ToggleSwitch'
import TextInput from '@cardinalapps/ui/src/components/forms/TextInput'
import Button from '@cardinalapps/ui/src/components/interaction/Button'
import Confirm from '@cardinalapps/ui/src/components/interaction/Confirm'
import List from '@cardinalapps/ui/src/components/interaction/List'

import { settingsSelectors } from '@cardinalapps/ui/src/store/slices/settings'
import { cloudUserSelectors } from '@cardinalapps/ui/src/store/slices/cloudUser'
import { toastActions } from '@cardinalapps/ui/src/store/slices/toast'
import { useAppDispatch } from '@cardinalapps/ui/src/hooks/useAppDispatch'
import useHasCapability from '@cardinalapps/ui/src/hooks/useHasCapability'

import {
  catalogErrorMessage,
  useDeleteCatalogProviderKeyMutation,
  useDisableCatalogMutation,
  useEnableCatalogMutation,
  useGetCatalogStatusQuery,
  useSetCatalogProviderKeyMutation,
} from '@cardinalapps/ui/src/store/apis/catalog'
import type { CatalogProviderView } from '@cardinalapps/ui/src/store/apis/catalog'

import i18n from '../i18n.json'

type Lang = keyof typeof i18n['oa.title']

// One provider's credit and the owner's personal key for it
function ProviderRow({ provider, lang, canUpdate }: { provider: CatalogProviderView, lang: Lang, canUpdate: boolean }) {
  const dispatch = useAppDispatch()
  const [draft, setDraft] = useState('')
  const [setKey, setting] = useSetCatalogProviderKeyMutation()
  const [deleteKey, deleting] = useDeleteCatalogProviderKeyMutation()

  const save = async () => {
    const result = await setKey({ provider: provider.id, key: draft.trim() })
    if ('error' in result) {
      dispatch(toastActions.addToQueue({ type: 'danger', title: i18n['oa.key.error'][lang], body: catalogErrorMessage(result.error) ?? undefined, ttl: 10000, showClose: true }))
      return
    }
    setDraft('')
  }

  return (
    <div
      className="online-artwork__provider"
      data-testid={`online-artwork-provider-${provider.id}`}
      data-key-set={provider.personalKey.set ? 'true' : 'false'}
    >
      <P>
        <strong>{provider.url ? <a href={provider.url} target="_blank" rel="noreferrer">{provider.name}</a> : provider.name}</strong>
        {provider.attribution ? ` · ${provider.attribution}` : ''}
      </P>

      {provider.personalKeyUrl && (
        <>
          <P>
            {provider.personalKey.set
              ? i18n['oa.key.set'][lang].replace('{last4}', provider.personalKey.last4 ?? '')
              : i18n['oa.key.unset'][lang]}
            {' '}
            <a href={provider.personalKeyUrl} target="_blank" rel="noreferrer">{i18n['oa.key.get'][lang]}</a>
          </P>

          {canUpdate && (
            <div className="online-artwork__key">
              <TextInput
                name={`catalog-key-${provider.id}`}
                type="password"
                value={draft}
                placeholder={i18n['oa.key.placeholder'][lang]}
                maxLength={128}
                onChange={(value) => setDraft(value)}
                onEnter={() => draft.trim() && save()}
              />
              <Button outline onClick={save} disabled={!draft.trim() || setting.isLoading}>
                {i18n['oa.key.save'][lang]}
              </Button>
              {provider.personalKey.set && (
                <Button textual onClick={() => { deleteKey(provider.id) }} disabled={deleting.isLoading}>
                  {i18n['oa.key.remove'][lang]}
                </Button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}

// Card for online artwork, which reaches providers through the Catalog cloud service
function OnlineArtwork() {
  const dispatch = useAppDispatch()
  const { lang } = useSelector(settingsSelectors.current) as { lang: Lang }
  const cloudLoggedIn = useSelector(cloudUserSelectors.loggedIn)
  const canRead = useHasCapability('ServerSettings.Read')
  const canUpdate = useHasCapability('ServerSettings.Update')

  const { data: status } = useGetCatalogStatusQuery(undefined, { skip: !canRead })
  const [enableCatalog] = useEnableCatalogMutation()
  const [disableCatalog] = useDisableCatalogMutation()
  const [saving, setSaving] = useState(false)
  const [confirmOff, setConfirmOff] = useState(false)

  const enabled = !!status?.enabled

  const toast = (type: 'danger' | 'warning', title: string, body?: string | null) => dispatch(toastActions.addToQueue({
    type, title, ...(body ? { body } : {}), ttl: 10000, showClose: true,
  }))

  const turnOn = async () => {
    setSaving(true)
    const result = await enableCatalog()
    if ('error' in result) {
      toast('danger', i18n['oa.enable.error'][lang], catalogErrorMessage(result.error))
    }
    setSaving(false)
  }

  const turnOff = async () => {
    setSaving(true)
    const result = await disableCatalog()
    if ('error' in result) {
      toast('danger', i18n['oa.disable.error'][lang], catalogErrorMessage(result.error))
    } else if (result.data.warnings?.length) {
      toast('warning', i18n['oa.disable.warnings'][lang], result.data.warnings.join(' '))
    }
    setSaving(false)
    setConfirmOff(false)
  }

  const handleChange = (value: boolean) => {
    if (saving) return
    if (value) {
      turnOn()
    } else {
      setConfirmOff(true)
    }
  }

  const state = !enabled ? 'off' : !status?.connected ? 'disconnected' : status.reachable ? 'on' : 'unreachable'
  const statusLabel = i18n[`oa.status.${state}`][lang]

  return (
    <CardGrid.Card
      size="m"
      id="online-artwork-card"
      className="cloud-service-card online-artwork"
      icon={<Icon fa="fas fa-images" />}
      header={<H5>{i18n['oa.title'][lang]}</H5>}
      headerRight={(
        <ToggleSwitch
          name="enable-online-artwork"
          value={enabled}
          onChange={handleChange}
          disabled={(!cloudLoggedIn && !enabled) || !canUpdate}
        />
      )}
      footer={enabled || cloudLoggedIn ? undefined : i18n['cloud-service.criteria.free'][lang]}
    >
      <WrittenText>
        <P>{i18n['oa.desc-1'][lang]}</P>
        <P>{i18n['oa.desc-2'][lang]}</P>
      </WrittenText>

      <List
        layout="compact"
        items={[{
          label: i18n['oa.status'][lang],
          value: <span data-testid="online-artwork-status" data-state={state}>{statusLabel}</span>,
        }]}
      />

      {status?.providers.map((provider) => (
        <ProviderRow key={provider.id} provider={provider} lang={lang} canUpdate={canUpdate} />
      ))}

      {confirmOff && (
        <Confirm
          title={i18n['oa.confirm-disable.title'][lang]}
          message={i18n['oa.confirm-disable.desc'][lang]}
          loading={saving}
          confirmButtonIsDangerous={true}
          onClose={(confirmed) => (confirmed ? turnOff() : setConfirmOff(false))}
        />
      )}
    </CardGrid.Card>
  )
}

export default OnlineArtwork
