import {
  BadGatewayException,
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  Post,
  Query,
  Req,
  ServiceUnavailableException,
} from '@nestjs/common'
import { ApiConflictResponse, ApiNotFoundResponse, ApiTags } from '@nestjs/swagger'

import { InvitationService } from './invitation.service'
import { CloudInvitation, CloudInvitationError } from './cloud-invitation.service'
import { InvitationsAuthError } from './invitations-token-refresher'

import { getCardinalTolkienFromHeaders } from '../../utils/jwt'
import { GetInvitationDto } from './dtos/GetInvitation.dto'
import { QueryInvitationDto } from './dtos/QueryInvitation.dto'
import { CreateInvitationDto } from './dtos/CreateInvitation.dto'
import { DeleteInvitationDto } from './dtos/DeleteInvitationDto'
import { StandardEndpoint } from '../../decorators/StandardEndpoint.decorator'

@Controller('/invitations')
@ApiTags('Invitations')
export class InvitationController {
  constructor(
    private readonly invitationService: InvitationService,
  ) {}

  /**
   * Get an invitation.
   */
  @Get(':id')
  @StandardEndpoint({
    summary: 'Get data about an invitation.',
    capabilities: ['Invitations.Read'],
  })
  async getInvitation(@Param() { id }: GetInvitationDto): Promise<CloudInvitation> {
    let invitation: CloudInvitation | null

    try {
      invitation = await this.invitationService.get(id)
    } catch (error) {
      throw asHttpError(error)
    }

    if (!invitation) {
      throw new NotFoundException()
    }

    return invitation
  }

  /**
   * Query invitations
   */
  @Get('/')
  @StandardEndpoint({
    summary: 'Query invitations.',
    description: 'Returns every invitation this server has, newest first, including the spent and expired ones. Filter with <code>status</code>.',
    capabilities: ['Invitations.Read'],
  })
  async queryInvitations(@Query() query: QueryInvitationDto): Promise<[CloudInvitation[], number]> {
    try {
      return await this.invitationService.query(query)
    } catch (error) {
      throw asHttpError(error)
    }
  }

  /**
   * Create a new invitation.
   */
  @Post('/')
  @StandardEndpoint({
    summary: 'Create a new invitation.',
    description: 'Creates a single-use invitation granting the given role. Requires the cloud account JWT header: the first invitation this server ever creates issues its invitations credential from Cardinal Cloud, which only the server owner can do.<br /><br />With <code>targetPublicUserId</code> the invitation is addressed to that one Cardinal account instead of being a shareable link: Cardinal Cloud emails the account an approval link, and the response carries no <code>shortcode</code> and no <code>url</code> because a direct invitation has neither.',
    capabilities: ['Invitations.Create'],
    cloudUserHeader: true,
    errors: {
      400: ['The cloud account JWT header is missing'],
      403: ['This server holds no invitations credential yet and the caller is not its owner'],
    },
  })
  @ApiNotFoundResponse({
    description: 'No Cardinal account can be invited under the given <code>targetPublicUserId</code>. The body carries the code <code>target_unavailable</code> and deliberately says no more.',
  })
  @ApiConflictResponse({
    description: 'Cardinal Cloud refused the creation. The body carries the cloud\'s code: <code>daily_invitation_limit</code> when the account has created 20 invitations in the trailing 24 hours.',
  })
  async createInvitation(
    @Body() createInvitationsDto: CreateInvitationDto,
    @Req() req,
  ): Promise<CloudInvitation> {
    const cloudJwt = getCardinalTolkienFromHeaders(req.headers)

    if (!cloudJwt) {
      throw new BadRequestException('A Cardinal Cloud account token is required to create an invitation.')
    }

    try {
      return await this.invitationService.create(createInvitationsDto, cloudJwt)
    } catch (error) {
      throw asHttpError(error)
    }
  }

  /**
   * Revoke an invitation.
   */
  @Delete(':id')
  @StandardEndpoint({
    summary: 'Revoke an invitation.',
    capabilities: ['Invitations.Delete'],
  })
  async deleteInvitation(@Param() { id }: DeleteInvitationDto): Promise<boolean> {
    let revoked: boolean

    try {
      revoked = await this.invitationService.delete(id)
    } catch (error) {
      throw asHttpError(error)
    }

    if (!revoked) {
      throw new NotFoundException()
    }

    return revoked
  }
}

/*
 * Cloud refusals keep their status on the way out. An unreachable cloud is not a refusal and must
 * not read as one, and a credential the cloud has stopped honouring is something the owner has to
 * act on rather than a fault in the request.
 *
 * The cloud's machine-readable `code` travels with the refusal too, because an admin client has to
 * tell one 409 from another — a daily limit reached and a target already invited want different
 * words on screen and neither can be recovered from prose.
 */
function asHttpError(error: unknown): unknown {
  if (error instanceof CloudInvitationError) {
    if (!error.cloudAnswered) {
      return new ServiceUnavailableException(error.message)
    }
    // 401 is the stored credential itself being refused, which the owner has to put right
    if (error.status === 400 || error.status === 401) {
      return new BadRequestException(refusalBody(error, 400))
    }
    if (error.status === 403) {
      return new ForbiddenException(refusalBody(error, 403))
    }
    if (error.status === 404) {
      return new NotFoundException(refusalBody(error, 404))
    }
    if (error.status === 409) {
      return new ConflictException(refusalBody(error, 409))
    }
    return new BadGatewayException(error.message)
  }

  if (error instanceof InvitationsAuthError) {
    return new BadRequestException(error.message)
  }

  return error
}

// A codeless refusal keeps the plain-string body Nest builds for it, so nothing else on the wire moves
function refusalBody(error: CloudInvitationError, statusCode: number): string | Record<string, unknown> {
  if (!error.code) {
    return error.message
  }

  return { statusCode, message: error.message, code: error.code }
}
