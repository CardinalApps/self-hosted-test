import * as ms from 'ms'
import { ConflictException, Injectable } from '@nestjs/common'

import { CloudInvitation, CloudInvitationError, CloudInvitationService } from './cloud-invitation.service'
import { INVITATIONS_CREDENTIAL_REFUSED } from './invitations-token-refresher'
import { CreateInvitationDto } from './dtos/CreateInvitation.dto'
import { QueryInvitationDto } from './dtos/QueryInvitation.dto'
import { SeatsService } from '../user/seats.service'

const DEFAULT_LIFETIME = ms('3 days')

export const NO_SEATS_AVAILABLE = 'no_seats_available'

/**
 * Invitations to this server are held by Cardinal's cloud, which is where a
 * person presents theirs when they sign in. This server keeps no copy: it
 * creates, lists and revokes them on the owner's behalf.
 */
@Injectable()
export class InvitationService {
  constructor(
    private readonly cloudInvitationService: CloudInvitationService,
    private readonly seatsService: SeatsService,
  ) {}

  /**
   * Gets a single invitation.
   */
  async get(invitationId: string): Promise<CloudInvitation | null> {
    if (!await this.cloudInvitationService.hasServerToken()) {
      return null
    }

    const invitations = await this.cloudInvitationService.list()

    return invitations.find((invitation) => invitation.invitationId === invitationId) || null
  }

  /**
   * Returns this server's invitations, newest first. The credential is only
   * minted by the first create, so a server without one has nothing to list —
   * that is a normal state, not an authorization problem.
   */
  async query(queryInvitationsDto: QueryInvitationDto): Promise<[CloudInvitation[], number]> {
    if (!await this.cloudInvitationService.hasServerToken()) {
      return [[], 0]
    }

    const invitations = await this.cloudInvitationService.list(queryInvitationsDto?.status)

    return [invitations, invitations.length]
  }

  /**
   * Revokes an invitation. False means the cloud holds no such invitation for
   * this server.
   */
  async delete(invitationId: string): Promise<boolean> {
    return await this.cloudInvitationService.revoke(invitationId)
  }

  /**
   * Invite someone to this media server.
   *
   * The credential this server signs its invitation calls with is minted here,
   * the first time anyone creates one, because the cloud will only issue it to
   * the account that claimed this server. A create is also what replaces a
   * credential the cloud has stopped honouring, for the same reason.
   *
   * A full server is refused up front: otherwise the invitee does all the work
   * of joining only to be turned away at sign-in.
   */
  async create(createInvitationsDto: CreateInvitationDto, cloudJwt: string): Promise<CloudInvitation> {
    if (!await this.seatsService.hasAvailableSeats()) {
      throw new ConflictException({
        statusCode: 409,
        message: 'Every seat on this server is taken, so nobody else can join it. Free a seat before inviting someone.',
        code: NO_SEATS_AVAILABLE,
      })
    }

    const invitation = {
      role: createInvitationsDto.role,
      expiresAt: createInvitationsDto.expiresAt || new Date(Date.now() + DEFAULT_LIFETIME).toISOString(),
      ...(createInvitationsDto.targetPublicUserId && { targetPublicUserId: createInvitationsDto.targetPublicUserId }),
    }

    await this.cloudInvitationService.ensureServerToken(cloudJwt)

    try {
      return await this.cloudInvitationService.create(invitation)
    } catch (error) {
      if (!(error instanceof CloudInvitationError && error.code === INVITATIONS_CREDENTIAL_REFUSED)) {
        throw error
      }
    }

    await this.cloudInvitationService.replaceRefusedServerToken(cloudJwt)

    return await this.cloudInvitationService.create(invitation)
  }
}
