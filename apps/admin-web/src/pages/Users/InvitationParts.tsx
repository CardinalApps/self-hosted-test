import { useSelector } from 'react-redux'
import {
  ACi18n,
  MediaServerCapabilities,
  MediaServerRoleName,
  MediaServerRoles,
  hasCapability,
} from '@cardinalapps/access-control/src'
import type { MediaServerCapability, MediaServerRoleNames } from '@cardinalapps/access-control/src'
import { ENABLE_REMOTE_ACCESS_SLUG } from '@cardinalapps/app-settings/src/admin/enable_remote_access'
import { ENABLE_REMOTE_ACCESS_DIRECT_SLUG } from '@cardinalapps/app-settings/src/admin/enable_remote_access_direct'

import Alert from '@cardinalapps/ui/src/components/interaction/Alert'
import Button from '@cardinalapps/ui/src/components/interaction/Button'
import List from '@cardinalapps/ui/src/components/interaction/List'
import DatePicker from '@cardinalapps/ui/src/components/forms/DatePicker'
import FormField from '@cardinalapps/ui/src/components/forms/FormField'
import Select from '@cardinalapps/ui/src/components/forms/Select'

import { settingsSelectors } from '@cardinalapps/ui/src/store/slices/settings'
import { invitationExpiryBounds, invitationRefusal } from '@cardinalapps/ui/src/store/apis/invitations'
import { connectDisplay, connectUrls, useGetConnectStatusQuery } from '@cardinalapps/ui/src/store/apis/remoteAccess'

import { MEDIA_SERVER_HOST } from '../../env'

import i18n from './i18n.json'

// The role an invitation offers until the owner picks another: every media app, nothing administrative
export const DEFAULT_INVITATION_ROLE: MediaServerRoleNames = MediaServerRoleName.MEDIA_APPS_USER

const SIGN_IN_CAPABILITIES = MediaServerCapabilities.filter((capability) => capability.endsWith('.Login'))

const CINEMA_SIGN_IN: MediaServerCapability = 'CinemaApp.Login'

/**
 * The sign-in capabilities a role grants, one per app it can be used in.
 */
export const roleSignIns = (roleName: string): MediaServerCapability[] => {
  const role = MediaServerRoles[roleName as MediaServerRoleNames]

  if (!role) {
    return []
  }

  return SIGN_IN_CAPABILITIES.filter((capability) => hasCapability(capability, role.capabilities))
}

const assignableRoleOptions = (lang: string) => Object.values(MediaServerRoles)
  .filter((role) => role.assignable)
  .map((role) => ({
    label: ACi18n[`role.${role.name}.name`]?.[lang],
    value: role.name,
  }))

type InvitationRoleFieldProps = {
  value: string,
  onChange: (role: string) => void,
}

export function InvitationRoleField({ value, onChange }: InvitationRoleFieldProps) {
  const { lang } = useSelector(settingsSelectors.current)
  const signIns = roleSignIns(value)
  const apps = signIns
    .map((capability) => i18n[`users.invite.role.app.${capability.split('.')[0]}`]?.[lang])
    .filter((name) => !!name)

  return (
    <FormField className="invitation-role-field" label={i18n['users.invite.link.create.role'][lang]} labelAsSpan={true}>
      <Select
        name="role"
        multi={false}
        value={value}
        selectPlaceholder={i18n['users.invite.link.create.role'][lang]}
        options={assignableRoleOptions(lang)}
        onChange={(role) => {
          if (role) {
            onChange(role)
          }
        }}
      />
      <div
        className="invitation-role-hint"
        data-testid="invitation-role-hint"
        data-sign-ins={signIns.join(' ')}
      >
        <span>
          {apps.length
            ? i18n['users.invite.role.apps'][lang].replace('{apps}', () => apps.join(', '))
            : i18n['users.invite.role.apps.none'][lang]}
        </span>
        {!signIns.includes(CINEMA_SIGN_IN) && (
          <span className="invitation-role-warning" data-testid="invitation-role-no-cinema">
            {i18n['users.invite.role.no-cinema'][lang]}
          </span>
        )}
      </div>
    </FormField>
  )
}

export function InvitationExpiryField({ id }: { id: string }) {
  const { lang } = useSelector(settingsSelectors.current)
  const { min, max } = invitationExpiryBounds()

  return (
    <FormField label={i18n['users.invite.link.create.expiration'][lang]} labelFor={id}>
      <DatePicker
        id={id}
        name="expiration"
        min={min}
        max={max}
        required={true}
        type="datetime-local"
      />
    </FormField>
  )
}

/**
 * Why a create was refused, in words the owner can act on.
 */
export function InvitationRefusalAlert({ error }: { error: unknown }) {
  const { lang } = useSelector(settingsSelectors.current)
  const { reason, message } = invitationRefusal(error)

  const text = reason === 'refused'
    ? [i18n['users.invite.refusal.refused'][lang], message].filter((part) => !!part).join(' ')
    : i18n[`users.invite.refusal.${reason}`][lang]

  return (
    <div className="invitation-refusal" data-testid="invitation-refusal" data-reason={reason}>
      <Alert type="error" message={text} />
    </div>
  )
}

/**
 * Why the history could not be listed. A refused credential is the one the owner can fix from here.
 */
export function InvitationsLoadError({ error }: { error: unknown }) {
  const { lang } = useSelector(settingsSelectors.current)
  const { reason } = invitationRefusal(error)

  return (
    <p className="no-invitations" data-testid="invitations-load-error" data-reason={reason}>
      {reason === 'credential_refused'
        ? i18n['users.invite.load-error.credential_refused'][lang]
        : i18n['users.invite.load-error'][lang]}
    </p>
  )
}

type PastInvitationsToggleProps = {
  count: number,
  expanded: boolean,
  onToggle: () => void,
}

// Revoked, expired and used invitations stay in the cloud's history for good, so they start folded away
export function PastInvitationsToggle({ count, expanded, onToggle }: PastInvitationsToggleProps) {
  const { lang } = useSelector(settingsSelectors.current)

  if (!count) {
    return null
  }

  return (
    <div className="past-invitations-toggle">
      <Button
        type="button"
        data-testid="invitations-past-toggle"
        data-expanded={expanded}
        data-count={count}
        onClick={onToggle}
      >
        {(expanded ? i18n['users.invite.past.hide'][lang] : i18n['users.invite.past.show'][lang])
          .replace('{num}', count.toString())}
      </Button>
    </div>
  )
}

/**
 * This server's address, for an owner to pass on. A direct invitation emails only a code, and the
 * invitee enters it while signing in to this server, so they need to be told where it is.
 */
export function ServerAddress() {
  const settings = useSelector(settingsSelectors.current)
  const { lang } = settings
  const remoteAccessOn = settings[ENABLE_REMOTE_ACCESS_SLUG] === true
  const directOn = settings[ENABLE_REMOTE_ACCESS_DIRECT_SLUG] === true

  const { data: status } = useGetConnectStatusQuery(undefined, { skip: !remoteAccessOn || !directOn })

  /* The same rule the Remote Access card uses: only an address the server is answering on right
     now, since an invitee handed a dead one has no way to tell why it fails. */
  const { assigned, vanity } = connectUrls(status, null)
  const remoteAddress = remoteAccessOn && directOn && connectDisplay(status).state === 'connected'
    ? vanity ?? assigned
    : null

  const address = remoteAddress ?? MEDIA_SERVER_HOST

  return (
    <div className="invitation-server-address" data-testid="invitation-server-address" data-source={remoteAddress ? 'remote_access' : 'current'}>
      <p>{i18n['users.invite.address.desc'][lang]}</p>
      <List
        layout="compact"
        items={[{
          label: i18n['users.invite.address.label'][lang],
          value: address,
          copyable: address,
          controls: ['copy'],
        }]}
      />
      {!remoteAddress && (
        <p className="invite-user-notice">{i18n['users.invite.address.local-only'][lang]}</p>
      )}
    </div>
  )
}
