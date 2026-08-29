import queryParams from '../../lib/net/queryParams'
import { UserType } from '../../types/user'

import { CommonOrderParams, PaginationParams } from '../types/api'
import { baseMediaServerApi } from './baseMediaServerApi'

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
  /* The share link and its code. `url`/`shortcode` are the cloud schema's names;
     `cloudLink`/`userFriendlyCode` are what the Media Server's own invitation entity called them.
     Read them through invitationLink()/invitationCode() rather than directly. */
  url?: string,
  shortcode?: string,
  cloudLink?: string,
  userFriendlyCode?: string,
}

export type CreateInvitationRequest = {
  role: string,
  expiresAt?: string,
}

export type InvitationErrorInfo = {
  status: number | null,
  message: string | null,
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

/* A bound invitation has been presented by someone who has not finished joining yet: it is still
   revocable and still holds the seat, so the counts an admin reads treat it as outstanding. */
export const isActiveInvitation = (invitation?: InvitationType | null): boolean => {
  return invitation?.status === 'active' || invitation?.status === 'bound'
}

/**
 * How many of the given invitations are still outstanding.
 */
export const activeInvitationCount = (invitations?: InvitationType[] | null): number => {
  return (invitations || []).filter(isActiveInvitation).length
}

/**
 * Reads the status and the server's own message out of an RTK Query error, so refusals the server
 * explains in prose (the owner-only first invitation, a claimed invitation that cannot be revoked)
 * reach the admin in the server's words rather than as a generic failure.
 */
export const parseInvitationError = (error?: unknown): InvitationErrorInfo => {
  const err = error as { status?: unknown, data?: unknown } | undefined
  const status = typeof err?.status === 'number' ? err.status : null
  const data = err?.data

  if (typeof data === 'string') {
    return { status, message: data }
  }

  const message = (data as { message?: unknown })?.message

  if (typeof message === 'string') {
    return { status, message }
  }

  if (Array.isArray(message) && typeof message[0] === 'string') {
    return { status, message: message[0] }
  }

  return { status, message: null }
}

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
