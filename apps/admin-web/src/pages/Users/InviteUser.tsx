import { useEffect, useState } from 'react'
import { useSelector } from 'react-redux'
import ms from 'ms'
import { ACi18n, MediaServerRoles } from '@cardinalapps/access-control/src'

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
import FormField from '@cardinalapps/ui/src/components/forms/FormField'
import Select from '@cardinalapps/ui/src/components/forms/Select'
import DatePicker from '@cardinalapps/ui/src/components/forms/DatePicker'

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
  isDirectInvitation,
  useCreateInvitationMutation,
  useDeleteInvitationMutation,
  useGetInvitationsQuery,
} from '@cardinalapps/ui/src/store/apis/invitations'
import { useGetInstanceQuery } from '@cardinalapps/ui/src/store/apis/instance'
import { DrawIntitationTabType } from './ManageInvitationsDrawer'

import i18n from './i18n.json'

import './styles.css'

/* Long enough that a typed name is one search rather than one per letter — the cloud allows an
   account fifteen searches in five minutes, and a search box is the easiest way to spend them. */
const SEARCH_DEBOUNCE = 350

function UserInvitations({ getExpiration }: DrawIntitationTabType) {
  const { lang } = useSelector(settingsSelectors.current)

  const [query, setQuery] = useState<string>('')
  const [results, setResults] = useState<PublicProfile[]>([])
  const [searching, setSearching] = useState<boolean>(false)
  const [searchFailure, setSearchFailure] = useState<PublicProfileSearchFailure | null>(null)
  const [searched, setSearched] = useState<boolean>(false)
  const [target, setTarget] = useState<PublicProfile>()
  const [sentTo, setSentTo] = useState<PublicProfile>()
  const [confirmingDelete, setConfirmingDelete] = useState<InvitationType>()
  const [ownPublicUserId, setOwnPublicUserId] = useState<string | null>(null)

  const { data: instance } = useGetInstanceQuery()
  const instanceId = instance?.instanceId

  const [createInvitation, createInvitationResult] = useCreateInvitationMutation({})
  const [deleteInvitation, deleteInvitationResult] = useDeleteInvitationMutation()

  const res = useGetInvitationsQuery({})
  const data = (res?.data?.[0] || []).filter(isDirectInvitation)

  /* Searching runs on the admin's own Cardinal account, so an admin signed in only to this server
     has nothing to search with and the box is theirs to read, not to type in. */
  const cloudSignedIn = hasCloudSession()
  const canSearch = cloudSignedIn && !!instanceId

  /* Your own account can be found — the search API is honest about who is findable — but it is
     filtered out of these results because the invitations backend refuses self-invites. */
  useEffect(() => {
    if (cloudSignedIn) {
      fetchOwnPublicUserId().then(setOwnPublicUserId)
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
    setSentTo(undefined)
    setQuery('')
    setResults([])
    setSearched(false)
  }

  /* A refusal is toasted by the store's error middleware and leaves the chosen account and the form
     exactly as they were, so only a success clears them. The outcome is read off this one call
     rather than off the mutation's `isSuccess`, which stays true and would not report a second
     invitation sent from the same drawer. */
  const handleSend = async (e, values) => {
    const sent = target

    const result = await createInvitation({
      role: values?.role,
      expiresAt: new Date(values?.expiration).toISOString(),
      targetPublicUserId: sent?.publicUserId,
    })

    if ('data' in result) {
      setSentTo(sent)
      setTarget(undefined)
    }
  }

  useEffect(() => {
    if (deleteInvitationResult.isSuccess || deleteInvitationResult.isError) {
      setConfirmingDelete(null)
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
                      onClick={() => setTarget(undefined)}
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
              <div className="invite-user-form">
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
                <FormField label={i18n['users.invite.link.create.expiration'][lang]} labelFor="invitation-user-expiration">
                  {/* The cloud accepts an expiry between 1 hour and 90 days out */}
                  <DatePicker
                    id="invitation-user-expiration"
                    name="expiration"
                    min={new Date(Date.now() + ms('1 hour')).toString()}
                    max={new Date(Date.now() + ms('90 days')).toString()}
                    required={true}
                    type="datetime-local"
                  />
                </FormField>
              </div>
              </Card>
            </Form>
          </div>
        )}

        {!!sentTo && (
          <div className="invite-user-sent" data-testid="invite-user-sent">
            <Alert type="success" message={i18n['users.invite.user.sent'][lang].replace('{name}', sentTo.publicName)} />
          </div>
        )}
      </Drawer.Section>

      <Drawer.Section title={i18n['users.invite-links.history.title'][lang]}>
        {!data?.length && <p className="no-invitations">{i18n['users.invite.user.none'][lang]}</p>}
        {!!data?.length && (
          <List
            name="user-invitations"
            items={data.map((invitation) => {
              /* The list carries the target's public ID and no name — the cloud tells a server who
                 an invitation is for, never who that account is. */
              const publicUserId = formatPublicUserId(invitation?.targetPublicUserId)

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
                        {publicUserId}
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
                      {/* Beside a Status of claimed or revoked, "Active until" would contradict it */}
                      {invitation?.status === 'active' && (
                        <P truncate={true}>
                          <Span>{getExpiration(invitation?.expiresAt)}</Span>
                        </P>
                      )}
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
                controls: ['delete'],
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
          message={
            i18n['users.invite.confirm-delete-for-user.desc'][lang]
              .replace('{username}', formatPublicUserId(confirmingDelete?.targetPublicUserId))
          }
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

export default UserInvitations
