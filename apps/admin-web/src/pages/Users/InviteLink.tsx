import { useEffect, useState } from 'react'
import { useSelector } from 'react-redux'
import ms from 'ms'
import { ACi18n, MediaServerRoles } from '@cardinalapps/access-control/src'

import Drawer from '@cardinalapps/ui/src/components/layout/Drawer'
import List from '@cardinalapps/ui/src/components/interaction/List'
import Button from '@cardinalapps/ui/src/components/interaction/Button'
import TextInput from '@cardinalapps/ui/src/components/forms/TextInput'
import DatePicker from '@cardinalapps/ui/src/components/forms/DatePicker'
import Select from '@cardinalapps/ui/src/components/forms/Select'
import Form from '@cardinalapps/ui/src/components/forms/Form'
import FormField from '@cardinalapps/ui/src/components/forms/FormField'
import Span from '@cardinalapps/ui/src/components/typography/Span'
import P from '@cardinalapps/ui/src/components/typography/P'
import Confirm from '@cardinalapps/ui/src/components/interaction/Confirm'
import { formatTimeAgo } from '@cardinalapps/ui/src/lib/formatting/time'

import { settingsSelectors } from '@cardinalapps/ui/src/store/slices/settings'
import { DrawIntitationTabType } from './ManageInvitationsDrawer'

import {
  InvitationType,
  invitationCode,
  invitationLink,
  isDirectInvitation,
  useCreateInvitationMutation,
  useGetInvitationsQuery,
  useDeleteInvitationMutation,
} from '@cardinalapps/ui/src/store/apis/invitations'

import i18n from './i18n.json'

import './styles.css'

function InvitationLinks({ getExpiration }: DrawIntitationTabType) {
  const { lang } = useSelector(settingsSelectors.current)
  const [generatedLink, setGeneratedLink] = useState<string>()
  const [confirmingDelete, setConfirmingDelete] = useState<InvitationType>()

  const [createInvitation, createInvitationResult] = useCreateInvitationMutation({})
  const [deleteInvitation, deleteInvitationResult] = useDeleteInvitationMutation()
  const res = useGetInvitationsQuery({})
  /* The cloud lists every invitation this server has. A direct invitation has no code and no link,
     so it belongs to the other tab and would be an empty row here. */
  const data = (res?.data?.[0] || []).filter((invitation) => !isDirectInvitation(invitation))

  const handleCreateInvitiationLink = (e, values) => {
    createInvitation({
      role: values?.role,
      expiresAt: new Date(values?.expiration).toISOString(),
    })
  }

  /**
   * Handle create success.
   */
  useEffect(() => {
    if (createInvitationResult.isSuccess) {
      setGeneratedLink(invitationLink(createInvitationResult.data) || undefined)
    }
  }, [createInvitationResult.isSuccess])

  /**
   * Handle delete success.
   */
  useEffect(() => {
    if (deleteInvitationResult.isSuccess) {
      setConfirmingDelete(null)
    }
  }, [deleteInvitationResult.isSuccess])

  /* Failures are toasted by the store's error middleware; this only dismisses the confirmation,
     which has no failure state of its own to sit in. */
  useEffect(() => {
    if (deleteInvitationResult.isError) {
      setConfirmingDelete(null)
    }
  }, [deleteInvitationResult.isError])

  return (
    <>
      <Drawer.Section className="create-invitiation-link">
        <p>{i18n['users.invite.link.create.notice'][lang]}</p>
        <Form
          className="create-invitation-link-form"
          onSubmit={(e, values) => handleCreateInvitiationLink(e, values)}
        >
          <FormField className="invitation-role-field" label={i18n['users.invite.link.create.role'][lang]} labelAsSpan={true}>
            <Select
              name="role"
              multi={false}
              selectPlaceholder={i18n['users.invite.link.create.role'][lang]}
              options={
                Object.values(MediaServerRoles)
                  .map((role) => {
                    if (!role.assignable) {
                      return null
                    }
                    return {
                      label: ACi18n[`role.${role.name}.name`]?.[lang],
                      value: role.name,
                    }
                  })
                  .filter((role) => !!role)
              }
            />
          </FormField>
          <FormField label={i18n['users.invite.link.create.expiration'][lang]} labelFor="invitation-link-expiration">
            {/* The cloud accepts an expiry between 1 hour and 90 days out */}
            <DatePicker
              id="invitation-link-expiration"
              name="expiration"
              min={new Date(Date.now() + ms('1 hour')).toString()}
              max={new Date(Date.now() + ms('90 days')).toString()}
              required={true}
              type="datetime-local"
            />
          </FormField>
          <Button
            className="create-invitation-link"
            data-testid="invitation-create-submit"
            type="submit"
            animation={createInvitationResult.isLoading ? 'loading' : null}
          >
            {i18n['users.invite.link.generate'][lang]}
          </Button>
        </Form>
        {!!generatedLink && (
          <TextInput
            className="generated-invitation-link"
            data-testid="invitation-generated-link"
            name="generated-link"
            value={generatedLink}
          />
        )}
      </Drawer.Section>
      <Drawer.Section title={i18n['users.invite-links.history.title'][lang]}>
        {!data?.length && <p className="no-invitations">{i18n['users.invite.link.none'][lang]}</p>}
        {!!data?.length && (
          <List
            name="invitations"
            items={data?.map((invitation) => {
              const link = invitationLink(invitation)

              return {
                label: (
                  <div
                    className="invite-link-info"
                    data-testid="invitation-row"
                    data-invitation-id={invitation?.invitationId}
                    data-status={invitation?.status}
                  >
                    <P truncate={true}>
                      <Span>
                        <strong>{i18n['users.invite.link.code'][lang]}</strong>
                        {invitationCode(invitation)}
                      </Span>
                    </P>
                    <P truncate={true}>
                      <Span>
                        <strong>{i18n['users.invite.link.cloud-link'][lang]}</strong>
                        <a href={link} target="_blank">{link}</a>
                      </Span>
                    </P>
                    <div>
                      <P truncate={true}>
                        <Span>
                          <strong>{i18n['users.invite.link.role'][lang]}</strong>
                          {ACi18n[`role.${invitation?.role}.name`]?.[lang] || invitation?.role}
                        </Span>
                      </P>
                      <P truncate={true}>
                        <Span>
                          <strong>{i18n['users.invite.link.status'][lang]}</strong>
                          {i18n[`users.invite.status.${invitation?.status}`]?.[lang] || invitation?.status}
                        </Span>
                      </P>
                      <P truncate={true}>
                        {/* A claimed or revoked row keeps its future date, so the clock alone would read as active */}
                        <Span>
                          {invitation?.status === 'active'
                            ? getExpiration(invitation?.expiresAt)
                            : i18n[`users.invite.status.${invitation?.status}`]?.[lang] || invitation?.status}
                        </Span>
                      </P>
                      <P truncate={true}>
                        <Span>
                          {
                            i18n['users.invite.link.created-at-by'][lang]
                              .replace('{ago}', formatTimeAgo(invitation?.createdAt, lang, 'exact'))
                          }
                        </Span>
                      </P>
                    </div>
                  </div>
                ),
                copyable: link || 'missing link',
                controls: ['copy', 'delete'],
                onDelete: () => {
                  setConfirmingDelete(invitation)
                },
              }
            })}
          />
        )}
      </Drawer.Section>
      {!!confirmingDelete && (
        <Confirm
          title={i18n['users.invite.confirm-delete.title'][lang]}
          message={i18n['users.invite.confirm-delete.desc'][lang]}
          loading={deleteInvitationResult.isLoading}
          confirmButtonIsDangerous={true}
          onClose={(confirmed) => {
            if (confirmed) {
              deleteInvitation(confirmingDelete?.invitationId)
            } else {
              setConfirmingDelete(null)
            }
          }}
        />
      )}
    </>
  )
}

export default InvitationLinks
