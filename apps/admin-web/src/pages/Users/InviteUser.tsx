import { useEffect, useState } from 'react'
import { useSelector } from 'react-redux'
import { ACi18n } from '@cardinalapps/access-control/src'

import Card from '@cardinalapps/ui/src/components/layout/Card'
import Alert from '@cardinalapps/ui/src/components/interaction/Alert'
import Drawer from '@cardinalapps/ui/src/components/layout/Drawer'
import List from '@cardinalapps/ui/src/components/interaction/List'
import SearchBar from '@cardinalapps/ui/src/components/interaction/SearchBar'
import Confirm from '@cardinalapps/ui/src/components/interaction/Confirm'
import Avatar from '@cardinalapps/ui/src/components/layout/Avatar'
import Button from '@cardinalapps/ui/src/components/interaction/Button'
import H5 from '@cardinalapps/ui/src/components/typography/H5'
import Span from '@cardinalapps/ui/src/components/typography/Span'
import P from '@cardinalapps/ui/src/components/typography/P'
import Form from '@cardinalapps/ui/src/components/forms/Form'

import { settingsSelectors } from '@cardinalapps/ui/src/store/slices/settings'
import { formatTimeAgo } from '@cardinalapps/ui/src/lib/formatting/time'
import { formatPublicUserId } from '@cardinalapps/ui/src/lib/formatting/publicUserId'
import {
  MIN_SEARCH_LENGTH,
  fetchOwnPublicUserId,
  hasCloudSession,
  isPublicUserId,
  searchPublicProfiles,
} from '@cardinalapps/ui/src/lib/auth/publicProfiles'
import type { PublicProfile, PublicProfileSearchFailure } from '@cardinalapps/ui/src/lib/auth/publicProfiles'

import {
  InvitationType,
  invitationRefusal,
  isActiveInvitation,
  isDirectInvitation,
  useCreateInvitationMutation,
  useDeleteInvitationMutation,
  useGetInvitationsQuery,
} from '@cardinalapps/ui/src/store/apis/invitations'
import { useGetInstanceQuery } from '@cardinalapps/ui/src/store/apis/instance'
import { useGetLicensingSeatsQuery } from '@cardinalapps/ui/src/store/apis/licensing'
import { DrawIntitationTabType } from './ManageInvitationsDrawer'
import {
  DEFAULT_INVITATION_ROLE,
  InvitationExpiryField,
  InvitationRefusalAlert,
  InvitationRoleField,
  InvitationsLoadError,
  PastInvitationsToggle,
  ServerAddress,
} from './InvitationParts'

import i18n from './i18n.json'

import './styles.css'

/* Long enough that a typed name is one search rather than one per letter — the cloud allows an
   account fifteen searches in five minutes, and a search box is the easiest way to spend them. */
const SEARCH_DEBOUNCE = 350

type Sent = {
  profile: PublicProfile,
  // The cloud revokes an account's earlier direct invitation when it is sent a new one
  replaced: boolean,
}

function UserInvitations({ getExpiration }: DrawIntitationTabType) {
  const { lang } = useSelector(settingsSelectors.current)

  const [query, setQuery] = useState<string>('')
  const [results, setResults] = useState<PublicProfile[]>([])
  const [searching, setSearching] = useState<boolean>(false)
  const [searchFailure, setSearchFailure] = useState<PublicProfileSearchFailure | null>(null)
  const [searched, setSearched] = useState<boolean>(false)
  const [target, setTarget] = useState<PublicProfile>()
  const [role, setRole] = useState<string>(DEFAULT_INVITATION_ROLE)
  const [sent, setSent] = useState<Sent>()
  const [refusal, setRefusal] = useState<unknown>(null)
  const [confirmingRevoke, setConfirmingRevoke] = useState<InvitationType>()
  const [showPast, setShowPast] = useState<boolean>(false)
  const [ownPublicUserId, setOwnPublicUserId] = useState<string | null>(null)

  const { data: instance } = useGetInstanceQuery()
  const instanceId = instance?.instanceId

  const [createInvitation, createInvitationResult] = useCreateInvitationMutation({})
  const [deleteInvitation, deleteInvitationResult] = useDeleteInvitationMutation()
  const { refetch: refetchSeats } = useGetLicensingSeatsQuery()

  const res = useGetInvitationsQuery({})
  const data = (res?.data?.[0] || []).filter(isDirectInvitation)
  const live = data.filter(isActiveInvitation)
  const past = data.filter((invitation) => !isActiveInvitation(invitation))

  const hasLiveInvitation = (profile?: PublicProfile) => !!profile
    && live.some((invitation) => invitation.targetPublicUserId === profile.publicUserId)

  /* Searching runs on the admin's own Cardinal account, so an admin signed in only to this server
     has nothing to search with and the box is theirs to read, not to type in. */
  const cloudSignedIn = hasCloudSession()
  const canSearch = cloudSignedIn && !!instanceId

  /* Your own account can be found — the search API is honest about who is findable — but it is
     filtered out of these results because the invitations backend refuses self-invites. */
  useEffect(() => {
    if (!cloudSignedIn) {
      return
    }

    let ignore = false
    fetchOwnPublicUserId().then((publicUserId) => {
      if (!ignore) {
        setOwnPublicUserId(publicUserId)
      }
    })

    return () => {
      ignore = true
    }
  }, [cloudSignedIn])

  const visibleResults = results.filter((profile) => profile.publicUserId !== ownPublicUserId)

  useEffect(() => {
    const term = query.trim()

    if (!canSearch || term.length < MIN_SEARCH_LENGTH) {
      setResults([])
      setSearchFailure(null)
      setSearched(false)
      return
    }

    let current = true

    setSearching(true)

    const timer = setTimeout(async () => {
      const result = await searchPublicProfiles(
        isPublicUserId(term)
          ? { publicUserId: term, instanceId }
          : { name: term, instanceId },
      )

      if (!current) {
        return
      }

      setResults(result.profiles)
      setSearchFailure(result.failure)
      setSearched(true)
      setSearching(false)
    }, SEARCH_DEBOUNCE)

    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [query, canSearch, instanceId])

  const handleSelect = (profile: PublicProfile) => {
    setTarget(profile)
    setSent(undefined)
    setRefusal(null)
    setQuery('')
    setResults([])
    setSearched(false)
  }

  const handleClear = () => {
    setTarget(undefined)
    setRefusal(null)
  }

  /* A refusal leaves the chosen account and the form exactly as they were, so only a success clears
     them. The outcome is read off this one call rather than off the mutation's `isSuccess`, which
     stays true and would not report a second invitation sent from the same drawer. */
  const handleSend = async (e, values) => {
    const profile = target

    if (!profile || !role) {
      return
    }

    const replaced = hasLiveInvitation(profile)

    setRefusal(null)

    const result = await createInvitation({
      role,
      expiresAt: new Date(values?.expiration).toISOString(),
      targetPublicUserId: profile.publicUserId,
    })

    if ('data' in result) {
      setSent({ profile, replaced })
      setTarget(undefined)
      return
    }

    setRefusal(result.error)

    if (invitationRefusal(result.error).reason === 'no_seats_available') {
      refetchSeats()
    }
  }

  useEffect(() => {
    if (deleteInvitationResult.isSuccess || deleteInvitationResult.isError) {
      setConfirmingRevoke(null)
    }
  }, [deleteInvitationResult.isSuccess, deleteInvitationResult.isError])

  const searchNotice = (): { state: string, text: string } | null => {
    if (!cloudSignedIn) {
      return { state: 'signed_out', text: i18n['users.invite.user.search.signed-out'][lang] }
    }
    if (searchFailure === 'search_limit') {
      return { state: 'search_limit', text: i18n['users.invite.user.search.limit'][lang] }
    }
    if (searchFailure === 'unavailable') {
      return { state: 'unavailable', text: i18n['users.invite.user.search.unavailable'][lang] }
    }
    return null
  }

  const notice = searchNotice()

  /* An empty answer shows inside the popout rather than as a notice below the bar, so a search
     that finds nobody shifts nothing around it. */
  const showEmptyResults = searched && !searching && !searchFailure && !visibleResults.length

  /* The list carries the target's public ID and no name — the cloud tells a server who an
     invitation is for, never who that account is. */
  const row = (invitation: InvitationType) => {
    const revocable = isActiveInvitation(invitation)

    return {
      label: (
        <div
          className="invite-link-info"
          data-testid="invitation-row"
          data-invitation-id={invitation?.invitationId}
          data-status={invitation?.status}
          data-public-user-id={invitation?.targetPublicUserId}
        >
          <P truncate={true}>
            <Span>
              <strong>{i18n['users.invite.user.public-id'][lang]}</strong>
              {formatPublicUserId(invitation?.targetPublicUserId)}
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
            {/* A bound invitation can still run out before its invitee joins; a spent one cannot */}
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
      controls: revocable ? ['revoke' as const] : [],
      onRevoke: () => {
        setConfirmingRevoke(invitation)
      },
    }
  }

  return (
    <>
      <Drawer.Section className="invite-cardinal-user">
        <p>{i18n['users.invite.user.create.notice'][lang]}</p>

        {!target && (
          <div className="invite-user-search" data-testid="invite-user-search">
            {/* A box that cannot search is worse than no box: the notice below says why it is gone */}
            {cloudSignedIn && (
              <div className="invite-user-search-anchor">
                <SearchBar
                  placeholder={i18n['users.invite-links.search.placeholder'][lang]}
                  value={query}
                  onChange={(e, value) => setQuery(value)}
                />
                {(!!visibleResults.length || showEmptyResults) && (
                  <ul className="public-profile-results" data-testid="public-profile-results">
                    {showEmptyResults && (
                      <li className="public-profile-empty" data-testid="public-profile-empty">
                        {i18n['users.invite.user.search.no-results'][lang]}
                      </li>
                    )}
                    {visibleResults.map((profile) => (
                      <li key={profile.publicUserId}>
                        <button
                          type="button"
                          className="public-profile-result"
                          data-testid="public-profile-result"
                          data-public-user-id={profile.publicUserId}
                          onClick={() => handleSelect(profile)}
                        >
                          <Avatar
                            size="s"
                            type={profile.avatar?.type}
                            image={profile.avatar?.image || undefined}
                            initials={profile.avatar?.initials || undefined}
                            color={profile.avatar?.color || undefined}
                          />
                          <span className="public-profile-name">{profile.publicName}</span>
                          <span className="public-profile-id">{formatPublicUserId(profile.publicUserId)}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
            {!!notice && (
              <p className="invite-user-notice" data-testid="invite-user-search-notice" data-state={notice.state}>
                {notice.text}
              </p>
            )}
            <p className="invite-user-notice">
              {i18n['users.invite-links.search.notice'][lang]}
            </p>
          </div>
        )}

        {!!target && (
          <div className="invite-user-target" data-testid="invite-user-selected" data-public-user-id={target.publicUserId}>
            <Form onSubmit={handleSend}>
              <Card
                padding="thin"
                bg={1}
                border={1}
                header={<H5>{i18n['users.invite.user.title'][lang]}</H5>}
                footer={
                  <>
                    <Button
                      data-testid="invite-user-submit"
                      type="submit"
                      animation={createInvitationResult.isLoading ? 'loading' : null}
                    >
                      {i18n['users.invite.user.send'][lang]}
                    </Button>
                    <Button
                      data-testid="invite-user-clear"
                      type="button"
                      onClick={handleClear}
                    >
                      {i18n['users.invite.user.cancel'][lang]}
                    </Button>
                  </>
                }
              >
              <div className="public-profile-result">
                <Avatar
                  size="s"
                  type={target.avatar?.type}
                  image={target.avatar?.image || undefined}
                  initials={target.avatar?.initials || undefined}
                  color={target.avatar?.color || undefined}
                />
                <span className="public-profile-name">{target.publicName}</span>
                <span className="public-profile-id">{formatPublicUserId(target.publicUserId)}</span>
              </div>
              {hasLiveInvitation(target) && (
                <p className="invite-user-notice" data-testid="invite-user-replaces">
                  {i18n['users.invite.user.replaces'][lang]}
                </p>
              )}
              <div className="invite-user-form">
                <InvitationRoleField value={role} onChange={setRole} />
                <InvitationExpiryField id="invitation-user-expiration" />
              </div>
              {!!refusal && <InvitationRefusalAlert error={refusal} />}
              </Card>
            </Form>
          </div>
        )}

        {!!sent && (
          <div className="invite-user-sent" data-testid="invite-user-sent" data-replaced={sent.replaced}>
            <Alert
              type="success"
              message={i18n['users.invite.user.sent'][lang].replace('{name}', () => sent.profile.publicName)}
            />
            {sent.replaced && <p>{i18n['users.invite.user.sent.replaced'][lang]}</p>}
            <ServerAddress />
          </div>
        )}
      </Drawer.Section>

      <Drawer.Section title={i18n['users.invite-links.history.title'][lang]}>
        {res.isError && <InvitationsLoadError error={res.error} />}
        {!res.isError && !data?.length && <p className="no-invitations">{i18n['users.invite.user.none'][lang]}</p>}
        {!!live.length && (
          <List
            name="user-invitations"
            items={live.map(row)}
          />
        )}
        <PastInvitationsToggle count={past.length} expanded={showPast} onToggle={() => setShowPast(!showPast)} />
        {showPast && !!past.length && (
          <List
            name="user-invitations-past"
            items={past.map(row)}
          />
        )}
      </Drawer.Section>

      {!!confirmingRevoke && (
        <Confirm
          title={i18n['users.invite.confirm-revoke.title'][lang]}
          message={
            i18n['users.invite.confirm-revoke-for-user.desc'][lang]
              .replace('{username}', () => formatPublicUserId(confirmingRevoke?.targetPublicUserId))
          }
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

export default UserInvitations
