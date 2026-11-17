import queryParams from '../../lib/net/queryParams'
import { UserType } from '../../types/user'

import { CommonOrderParams, PaginationParams } from '../types/api'
import { baseMediaServerApi } from './baseMediaServerApi'
import type { QuietExtraOptions } from './baseMediaServerApi'

/* The Media Server's invitation endpoints are a proxy in front of the cloud's invitation records,
   so what lands here is the cloud's CloudInvitation shape. `status` is derived cloud-side and
   arrives already resolved; there is nothing to compute from dates on this side. */
export type InvitationStatus = 'active' | 'bound' | 'claimed' | 'expired' | 'revoked'

export type InvitationType = {
  invitationId: string,
  role: string,
  status: InvitationStatus,
  expiresAt: Date,
  createdAt: string,
  createdBy?: UserType,
  claimedByUserId?: string | null,
  /* Set only on a direct invitation, which reaches its target by email: there is no code and no
     link to show for one, so `url`/`shortcode` are absent on those rows. */
  targetPublicUserId?: string | null,
  /* The share link and its code. `url`/`shortcode` are the cloud schema's names;
     `cloudLink`/`userFriendlyCode` are what the Media Server's own invitation entity called them.
     Read them through invitationLink()/invitationCode() rather than directly. Both are also left
     out of the list for a caller without Invitations.Create, so a link row can lack them too. */
  url?: string,
  shortcode?: string,
  cloudLink?: string,
  userFriendlyCode?: string,
}

export type CreateInvitationRequest = {
  role: string,
  expiresAt?: string,
  targetPublicUserId?: string,
}

/**
 * The share link for an invitation, or null when the row carries neither field.
 */
export const invitationLink = (invitation?: InvitationType | null): string | null => {
  return invitation?.url || invitation?.cloudLink || null
}

/**
 * The human-readable code for an invitation, or null when the row carries neither field.
 */
export const invitationCode = (invitation?: InvitationType | null): string | null => {
  return invitation?.shortcode || invitation?.userFriendlyCode || null
}

/**
 * Whether this invitation was addressed to one account rather than issued as a shareable link.
 */
export const isDirectInvitation = (invitation?: InvitationType | null): boolean => {
  return !!invitation?.targetPublicUserId
}

/* A bound invitation has been presented by someone who has not finished joining yet. It is still
   revocable, so the counts an admin reads treat it as outstanding, but it holds no seat: a seat is
   taken only when the invitee joins, and the server can be full by then. */
export const isActiveInvitation = (invitation?: InvitationType | null): boolean => {
  return invitation?.status === 'active' || invitation?.status === 'bound'
}

/**
 * How many of the given invitations are still outstanding.
 */
export const activeInvitationCount = (invitations?: InvitationType[] | null): number => {
  return (invitations || []).filter(isActiveInvitation).length
}

// The window the cloud accepts for an invitation's expiry
export const INVITATION_MIN_EXPIRY_MS = 60 * 60 * 1000
export const INVITATION_MAX_EXPIRY_MS = 90 * 24 * 60 * 60 * 1000

/* A datetime-local input drops the seconds off its bounds, and the request reaches the cloud some
   time after the form rendered, so the earliest expiry on offer keeps clear of the cloud's floor. */
const MIN_EXPIRY_MARGIN_MS = 5 * 60 * 1000

/**
 * The earliest and latest expiry the cloud accepts from `now`, as ISO strings.
 */
export const invitationExpiryBounds = (now: number = Date.now()): { min: string, max: string } => {
  return {
    min: new Date(now + INVITATION_MIN_EXPIRY_MS + MIN_EXPIRY_MARGIN_MS).toISOString(),
    max: new Date(now + INVITATION_MAX_EXPIRY_MS).toISOString(),
  }
}

/* Why a create or the list was refused, for the ones an owner can act on differently. `refused` is
   everything else, carrying the server's own message when it sent a readable one. */
export type InvitationRefusalReason =
  | 'no_seats_available'
  | 'daily_invitation_limit'
  | 'target_unavailable'
  | 'cloud_unreachable'
  | 'credential_refused'
  | 'wrong_account'
  | 'refused'

export type InvitationRefusal = {
  reason: InvitationRefusalReason,
  message: string | null,
}

const CODED_REFUSALS: InvitationRefusalReason[] = ['no_seats_available', 'daily_invitation_limit', 'target_unavailable']

// The Media Server's code for an invitations credential it no longer holds, or that the cloud refused
const CREDENTIAL_REFUSED = 'invitations_credential_refused'

// The cloud's code for a token from a sign-in to some other server, which only signing in again fixes
const INSTANCE_MISMATCH = 'instance_mismatch'

/**
 * Reads an RTK Query error from creating an invitation.
 */
export const invitationRefusal = (error: unknown): InvitationRefusal => {
  const status = (error as { status?: unknown } | null | undefined)?.status
  const data = (error as { data?: unknown } | null | undefined)?.data as Record<string, unknown> | undefined
  const code = typeof data?.code === 'string' ? data.code : null
  const message = typeof data?.message === 'string' && data.message ? data.message : null

  if (code && (CODED_REFUSALS as string[]).includes(code)) {
    return { reason: code as InvitationRefusalReason, message }
  }

  if (code === CREDENTIAL_REFUSED || (status === 403 && code === INSTANCE_MISMATCH)) {
    return { reason: 'credential_refused', message }
  }

  if (status === 503 || status === 'FETCH_ERROR' || status === 'TIMEOUT_ERROR') {
    return { reason: 'cloud_unreachable', message }
  }

  /* Servers from before CREDENTIAL_REFUSED sent a codeless 400 with a string message for it, where
     request validation sends a list and the cloud's own 400s always carry a code. */
  if (status === 400 && !code && message) {
    return { reason: 'credential_refused', message }
  }

  // A create made with a Cardinal account other than the one that owns this server
  if (status === 403) {
    return { reason: 'wrong_account', message }
  }

  return { reason: 'refused', message }
}

// The callers of these render their own failures in place, so the store does not toast them
const QUIET: QuietExtraOptions = { quiet: true }

export const invitationApi = baseMediaServerApi
  .enhanceEndpoints({
    addTagTypes: ['Invitation.List'],
  })
  .injectEndpoints({
    endpoints: (builder) => ({
      getInvitations: builder.query<
        [InvitationType[], number],
        PaginationParams & {
          order?: CommonOrderParams,
          orderBy?: 'createdAt',
          status?: InvitationStatus,
        }
      >({
        query: ({ take, skip, order, orderBy, status }) => {
          return queryParams('/invitations', {
            ...(take && { take }),
            ...(skip && { skip }),
            ...(order && { order }),
            ...(orderBy && { orderBy }),
            ...(status && { status }),
          })
        },
        providesTags: ['Invitation.List'],
        extraOptions: QUIET,
      }),

      createInvitation: builder.mutation<
        InvitationType,
        CreateInvitationRequest
      >({
        query: (body) => ({
          url: '/invitations',
          method: 'POST',
          body,
        }),
        invalidatesTags: ['Invitation.List'],
        extraOptions: QUIET,
      }),

      deleteInvitation: builder.mutation<
        boolean,
        string
      >({
        query: (id) => ({
          url: `invitations/${id}`,
          method: 'DELETE',
        }),
        invalidatesTags: ['Invitation.List'],
      }),
    }),
  })

export const {
  useGetInvitationsQuery,
  useCreateInvitationMutation,
  useDeleteInvitationMutation,
} = invitationApi
