import { useEffect, useState } from 'react'
import { useSelector } from 'react-redux'
import ms from 'ms'

import { useAppDispatch } from '@cardinalapps/ui/src/hooks/useAppDispatch'
import useHasCapability from '@cardinalapps/ui/src/hooks/useHasCapability'
import Card from '@cardinalapps/ui/src/components/layout/Card'
import Drawer from '@cardinalapps/ui/src/components/layout/Drawer'
import List from '@cardinalapps/ui/src/components/interaction/List'
import Alert from '@cardinalapps/ui/src/components/interaction/Alert'
import Button from '@cardinalapps/ui/src/components/interaction/Button'
import Confirm from '@cardinalapps/ui/src/components/interaction/Confirm'
import P from '@cardinalapps/ui/src/components/typography/P'
import Span from '@cardinalapps/ui/src/components/typography/Span'
import TextInput from '@cardinalapps/ui/src/components/forms/TextInput'
import Select from '@cardinalapps/ui/src/components/forms/Select'
import Form from '@cardinalapps/ui/src/components/forms/Form'
import FormField from '@cardinalapps/ui/src/components/forms/FormField'

import { copyToClipboard } from '@cardinalapps/ui/src/lib/clipboard/copy'
import { formatShortDate, formatTimeAgo } from '@cardinalapps/ui/src/lib/formatting/time'
import { settingsSelectors } from '@cardinalapps/ui/src/store/slices/settings'
import { toastActions } from '@cardinalapps/ui/src/store/slices/toast'
import { UserType } from '@cardinalapps/ui/src/types/user'

import {
  PersonalAccessTokenView,
  takePersonalAccessTokenSecret,
  useCreatePersonalAccessTokenMutation,
  useGetPersonalAccessTokensQuery,
  useRevokePersonalAccessTokenMutation,
} from '@cardinalapps/ui/src/store/apis/personalAccessTokens'

import i18n from './i18n.json'

import './styles.css'

type PersonalAccessTokensProps = {
  user: UserType,
}

const MAX_LABEL_LENGTH = 100

const EXPIRATION_OPTIONS = ['15m', '1h', '6h', '1d', '14d', '30d', '90d', '1y', 'unlimited']

function PersonalAccessTokens({ user }: PersonalAccessTokensProps) {
  const dispatch = useAppDispatch()
  const { lang } = useSelector(settingsSelectors.current)
  const canRead = useHasCapability('PersonalAccessTokens.Read')
  const canCreate = useHasCapability('PersonalAccessTokens.Create')
  const canDelete = useHasCapability('PersonalAccessTokens.Delete')

  const [revealedSecret, setRevealedSecret] = useState<string>()
  const [confirmingRevoke, setConfirmingRevoke] = useState<PersonalAccessTokenView>()
  // The create form is uncontrolled, so it is remounted to clear it after a token is issued
  const [formKey, setFormKey] = useState(0)

  const [createToken, createTokenResult] = useCreatePersonalAccessTokenMutation()
  const [revokeToken, revokeTokenResult] = useRevokePersonalAccessTokenMutation()
  const { data: tokens } = useGetPersonalAccessTokensQuery(user?.userId, { skip: !canRead || !user?.userId })

  const handleCreate = (e, values) => {
    const duration = values?.expiration
    const expiration = duration && duration !== 'unlimited'
      ? new Date(Date.now() + ms(duration)).toISOString()
      : undefined

    createToken({
      userId: user?.userId,
      label: values?.label,
      expiresAt: expiration,
    })
  }

  const handleCopySecret = () => {
    copyToClipboard(revealedSecret)
    dispatch(toastActions.addToQueue({
      type: 'success',
      title: i18n['users.pat.secret.copied'][lang],
      ttl: 5000,
    }))
  }

  /**
   * Handle create success. The secret is handed over by the api rather than read out of the
   * response, which never carries it into the cache.
   */
  useEffect(() => {
    if (createTokenResult.isSuccess) {
      setRevealedSecret(takePersonalAccessTokenSecret())
      setFormKey((key) => key + 1)
      dispatch(toastActions.addToQueue({
        type: 'success',
        title: i18n['users.pat.create.success'][lang],
        ttl: 5000,
      }))
    }
  }, [createTokenResult.isSuccess])

  /**
   * Handle revoke success.
   */
  useEffect(() => {
    if (revokeTokenResult.isSuccess) {
      setConfirmingRevoke(null)
      dispatch(toastActions.addToQueue({
        type: 'success',
        title: i18n['users.pat.revoke.success'][lang],
        ttl: 5000,
      }))
    }
  }, [revokeTokenResult.isSuccess])

  /*
   * A failed revoke closes the dialogue rather than leaving it spinning. The failure itself is
   * announced by the store's HTTP error middleware, which toasts every rejected request.
   */
  useEffect(() => {
    if (revokeTokenResult.isError) {
      setConfirmingRevoke(null)
    }
  }, [revokeTokenResult.isError])

  const expiryText = (token: PersonalAccessTokenView) => {
    if (!token?.expiresAt) {
      return i18n['users.pat.expires.never'][lang]
    }

    if (new Date(token.expiresAt).getTime() <= Date.now()) {
      return i18n['users.pat.expired'][lang]
    }

    return i18n['users.pat.expires-at'][lang].replace('{date}', formatShortDate(token.expiresAt, lang))
  }

  const lastUsedText = (token: PersonalAccessTokenView) => {
    return token?.lastUsedAt
      ? i18n['users.pat.last-used'][lang].replace('{ago}', formatTimeAgo(token.lastUsedAt, lang, 'exact'))
      : i18n['users.pat.last-used.never'][lang]
  }

  return (
    <>
      <Drawer.Section
        className="user-personal-access-tokens"
        title={i18n['users.pat.title'][lang]}
        capabilities={['PersonalAccessTokens.Read']}
      >
        <Card padding="thin">
          <P>{i18n['users.pat.notice'][lang]}</P>
          <Form key={formKey} className="create-personal-access-token" onSubmit={handleCreate}>
            <FormField label={i18n['users.pat.label'][lang]} labelFor="personal-access-token-label">
              <TextInput
                id="personal-access-token-label"
                name="label"
                data-testid="pat-label-input"
                placeholder={i18n['users.pat.label.placeholder'][lang]}
                maxLength={MAX_LABEL_LENGTH}
                disabled={!canCreate}
              />
            </FormField>
            <FormField
              label={i18n['users.pat.expiration'][lang]}
              labelFor="personal-access-token-expiration"
            >
              <div data-testid="pat-expiration-field">
                <Select
                  name="expiration"
                  value="unlimited"
                  options={EXPIRATION_OPTIONS.reduce((options, duration) => ({
                    ...options,
                    [duration]: i18n[`users.pat.expiration.option.${duration}`][lang],
                  }), {})}
                />
              </div>
            </FormField>
            <footer>
              <Button
                type="submit"
                textual={true}
                data-testid="pat-create-submit"
                disabled={!canCreate}
                animation={createTokenResult.isLoading ? 'loading' : null}
              >
                {i18n['users.pat.create'][lang]}
              </Button>
            </footer>
          </Form>
          {!!revealedSecret && (
            <div className="revealed-personal-access-token" data-testid="pat-secret-reveal">
              <Alert type="warning" message={i18n['users.pat.secret.warning'][lang]} />
              <FormField label={i18n['users.pat.secret.label'][lang]} labelFor="personal-access-token-secret">
                <TextInput
                  id="personal-access-token-secret"
                  name="personal-access-token-secret"
                  data-testid="pat-secret-value"
                  value={revealedSecret}
                />
              </FormField>
              <Drawer.Subsection>
                <Button data-testid="pat-secret-copy" icon="fas fa-copy" onClick={handleCopySecret}>
                  {i18n['users.pat.secret.copy'][lang]}
                </Button>
              </Drawer.Subsection>
            </div>
          )}
          <div className="personal-access-token-history">
            <P className="pat-history-title">{i18n['users.pat.history.title'][lang]}</P>
            {!tokens?.length && (
              <div data-testid="pat-empty">
                <P>{i18n['users.pat.none'][lang]}</P>
              </div>
            )}
            {!!tokens?.length && (
              <List
                data-testid="pat-list"
                maxHeight={260}
                /* The metadata is stacked under the label rather than given the value column: the
                   drawer is narrow, and the column's share of it fits about a third of this line. */
                items={tokens.map((token) => ({
                  id: token.tokenId,
                  label: (
                    <>
                      <Span>{token.label}</Span>
                      <br />
                      <Span>
                        {[
                          i18n['users.pat.created-at'][lang].replace('{date}', formatShortDate(token.createdAt, lang)),
                          expiryText(token),
                          lastUsedText(token),
                        ].join(' · ')}
                      </Span>
                    </>
                  ),
                  title: i18n['users.pat.row.title'][lang].replace('{id}', token.tokenId),
                  copyable: token.tokenId,
                  controls: canDelete ? ['copy', 'delete'] : ['copy'],
                  onDelete: () => setConfirmingRevoke(token),
                }))}
              />
            )}
          </div>
        </Card>
      </Drawer.Section>
      {!!confirmingRevoke && (
        <Confirm
          title={i18n['users.pat.revoke.title'][lang]}
          message={i18n['users.pat.revoke.desc'][lang]}
          loading={revokeTokenResult.isLoading}
          confirmButtonIsDangerous={true}
          onClose={(confirmed) => {
            if (confirmed) {
              revokeToken({ userId: user?.userId, tokenId: confirmingRevoke?.tokenId })
            } else {
              setConfirmingRevoke(null)
            }
          }}
        />
      )}
    </>
  )
}

export default PersonalAccessTokens
