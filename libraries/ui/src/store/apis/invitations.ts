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
  /* Set only on a direct invitation, which reaches its target by email: there is no code and no
     link to show for one, so `url`/`shortcode` are absent on those rows. */
  targetPublicUserId?: string | null,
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
