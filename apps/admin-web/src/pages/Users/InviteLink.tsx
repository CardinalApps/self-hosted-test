import { useEffect, useState } from 'react'
import { useSelector } from 'react-redux'
import { ACi18n } from '@cardinalapps/access-control/src'

import Drawer from '@cardinalapps/ui/src/components/layout/Drawer'
import List from '@cardinalapps/ui/src/components/interaction/List'
import Button from '@cardinalapps/ui/src/components/interaction/Button'
import TextInput from '@cardinalapps/ui/src/components/forms/TextInput'
import Form from '@cardinalapps/ui/src/components/forms/Form'
import Span from '@cardinalapps/ui/src/components/typography/Span'
import P from '@cardinalapps/ui/src/components/typography/P'
import Confirm from '@cardinalapps/ui/src/components/interaction/Confirm'
import { formatTimeAgo } from '@cardinalapps/ui/src/lib/formatting/time'
import { hasCloudSession } from '@cardinalapps/ui/src/lib/auth/publicProfiles'

import { settingsSelectors } from '@cardinalapps/ui/src/store/slices/settings'
import { useGetLicensingSeatsQuery } from '@cardinalapps/ui/src/store/apis/licensing'
import { DrawIntitationTabType } from './ManageInvitationsDrawer'

import {
  InvitationType,
  invitationCode,
  invitationLink,
  invitationRefusal,
  isActiveInvitation,
  isDirectInvitation,
  useCreateInvitationMutation,
  useGetInvitationsQuery,
  useDeleteInvitationMutation,
} from '@cardinalapps/ui/src/store/apis/invitations'

import {
  DEFAULT_INVITATION_ROLE,
  InvitationExpiryField,
  InvitationRefusalAlert,
  InvitationRoleField,
  InvitationsLoadError,
  PastInvitationsToggle,
} from './InvitationParts'

import i18n from './i18n.json'

import './styles.css'

function InvitationLinks({ getExpiration }: DrawIntitationTabType) {
  const { lang } = useSelector(settingsSelectors.current)
  const [role, setRole] = useState<string>(DEFAULT_INVITATION_ROLE)
  const [generatedLink, setGeneratedLink] = useState<string>()
  const [refusal, setRefusal] = useState<unknown>(null)
  const [confirmingRevoke, setConfirmingRevoke] = useState<InvitationType>()
  const [showPast, setShowPast] = useState<boolean>(false)

  const [createInvitation, createInvitationResult] = useCreateInvitationMutation({})
  const [deleteInvitation, deleteInvitationResult] = useDeleteInvitationMutation()
  const { refetch: refetchSeats } = useGetLicensingSeatsQuery()
  const res = useGetInvitationsQuery({})
  /* The cloud lists every invitation this server has. A direct invitation has no code and no link,
     so it belongs to the other tab and would be an empty row here. */
  const data = (res?.data?.[0] || []).filter((invitation) => !isDirectInvitation(invitation))
  const live = data.filter(isActiveInvitation)
  const past = data.filter((invitation) => !isActiveInvitation(invitation))

  // Creating an invitation is the owner's own Cardinal account at work, so without one there is nothing to create with
  const cloudSignedIn = hasCloudSession()

  /* The outcome is read off this one call rather than off the mutation's flags, which keep the
     previous call's answer and would leave its link on screen beside a refusal. */
  const handleCreateInvitiationLink = async (e, values) => {
    if (!role) {
      return
    }

    setGeneratedLink(undefined)
    setRefusal(null)

    const result = await createInvitation({
      role,
      expiresAt: new Date(values?.expiration).toISOString(),
    })

    if ('data' in result) {
      setGeneratedLink(invitationLink(result.data) || undefined)
      return
    }

    setRefusal(result.error)

    if (invitationRefusal(result.error).reason === 'no_seats_available') {
      refetchSeats()
    }
  }

  /* Failures are toasted by the store's error middleware; this only dismisses the confirmation,
     which has no failure state of its own to sit in. */
  useEffect(() => {
    if (deleteInvitationResult.isSuccess || deleteInvitationResult.isError) {
      setConfirmingRevoke(null)
    }
  }, [deleteInvitationResult.isSuccess, deleteInvitationResult.isError])

  const row = (invitation: InvitationType) => {
    const link = invitationLink(invitation)
    const code = invitationCode(invitation)
    const revocable = isActiveInvitation(invitation)

    return {
      label: (
        <div
          className="invite-link-info"
          data-testid="invitation-row"
          data-invitation-id={invitation?.invitationId}
          data-status={invitation?.status}
        >
          {!!code && (
            <P truncate={true}>
              <Span>
                <strong>{i18n['users.invite.link.code'][lang]}</strong>
                {code}
              </Span>
            </P>
          )}
          {!!link && (
            <P truncate={true}>
              <Span>
                <strong>{i18n['users.invite.link.cloud-link'][lang]}</strong>
                <a href={link} target="_blank" rel="noreferrer">{link}</a>
              </Span>
            </P>
          )}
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
            {/* A claimed or revoked row keeps its future date, so the clock would read as still live */}
            {revocable && (
              <P truncate={true} className="invitation-expiry">
                <Span>{getExpiration(invitation?.expiresAt)}</Span>
              </P>
            )}
            <P truncate={true}>
              <Span>
                {
                  i18n['users.invite.link.created-at-by'][lang]
                    .replace('{ago}', () => formatTimeAgo(invitation?.createdAt, lang, 'exact'))
                }
              </Span>
            </P>
          </div>
        </div>
      ),
      ...(revocable && link ? { copyable: link } : {}),
      controls: [
        ...(revocable && link ? ['copy' as const] : []),
        ...(revocable ? ['revoke' as const] : []),
      ],
      onRevoke: () => {
        setConfirmingRevoke(invitation)
      },
    }
  }

  return (
    <>
      <Drawer.Section className="create-invitiation-link">
        <p>{i18n['users.invite.link.create.notice'][lang]}</p>
        {!cloudSignedIn && (
          <p className="invite-user-notice" data-testid="invite-link-notice" data-state="signed_out">
            {i18n['users.invite.link.signed-out'][lang]}
          </p>
        )}
        {cloudSignedIn && (
          <>
            <Form
              className="create-invitation-link-form"
              onSubmit={(e, values) => handleCreateInvitiationLink(e, values)}
            >
              <InvitationRoleField value={role} onChange={setRole} />
              <InvitationExpiryField id="invitation-link-expiration" />
              <Button
                className="create-invitation-link"
                data-testid="invitation-create-submit"
                type="submit"
                animation={createInvitationResult.isLoading ? 'loading' : null}
              >
                {i18n['users.invite.link.generate'][lang]}
              </Button>
            </Form>
            {!!refusal && <InvitationRefusalAlert error={refusal} />}
            {!!generatedLink && (
              <TextInput
                className="generated-invitation-link"
                data-testid="invitation-generated-link"
                name="generated-link"
                value={generatedLink}
              />
            )}
          </>
        )}
      </Drawer.Section>
      <Drawer.Section title={i18n['users.invite-links.history.title'][lang]}>
        {res.isError && <InvitationsLoadError error={res.error} />}
        {!res.isError && !data?.length && <p className="no-invitations">{i18n['users.invite.link.none'][lang]}</p>}
        {!!live.length && (
          <List
            name="invitations"
            items={live.map(row)}
          />
        )}
        <PastInvitationsToggle count={past.length} expanded={showPast} onToggle={() => setShowPast(!showPast)} />
        {showPast && !!past.length && (
          <List
            name="invitations-past"
            items={past.map(row)}
          />
        )}
      </Drawer.Section>
      {!!confirmingRevoke && (
        <Confirm
          title={i18n['users.invite.confirm-revoke.title'][lang]}
          message={i18n['users.invite.confirm-revoke.desc'][lang]}
          confirmButtonText={i18n['users.invite.confirm-revoke.button'][lang]}
          loading={deleteInvitationResult.isLoading}
          confirmButtonIsDangerous={true}
          onClose={(confirmed) => {
            if (confirmed) {
              deleteInvitation(confirmingRevoke?.invitationId)
            } else {
              setConfirmingRevoke(null)
            }
          }}
        />
      )}
    </>
  )
}

export default InvitationLinks
