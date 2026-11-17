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
import { getMediaServerRole, hasCapabilities, MediaServerCapability, MediaServerRoleName } from '@cardinalapps/access-control/dist/cjs'

import { InvitationService } from './invitation.service'
import { CloudInvitation, CloudInvitationError } from './cloud-invitation.service'
import { InvitationsAuthError } from './invitations-token-refresher'
import { UserService } from '../user/user.service'
import { User } from '../user/user.entity'

import { CloudUserJWTPayload, getCardinalTolkienFromHeaders, getJWTPayload } from '../../utils/jwt'
import { CurrentUser } from '../../decorators/CurrentUser.decorator'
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
    private readonly userService: UserService,
  ) {}

  /**
   * Get an invitation.
   */
  @Get(':id')
  @StandardEndpoint({
    summary: 'Get data about an invitation.',
    description: 'The <code>shortcode</code> and <code>url</code> of a live invitation let whoever holds them join this server, so they are only returned to callers who may create invitations.',
    capabilities: ['Invitations.Read'],
  })
  async getInvitation(@Param() { id }: GetInvitationDto, @CurrentUser() user: User): Promise<CloudInvitation> {
    let invitation: CloudInvitation | null

    try {
      invitation = await this.invitationService.get(id)
    } catch (error) {
      throw asHttpError(error)
    }

    if (!invitation) {
      throw new NotFoundException()
    }

    return mayCreateInvitations(user) ? invitation : withoutCode(invitation)
  }

  /**
   * Query invitations
   */
  @Get('/')
  @StandardEndpoint({
    summary: 'Query invitations.',
    description: 'Returns every invitation this server has, newest first, including the spent and expired ones. Filter with <code>status</code>.<br /><br />The <code>shortcode</code> and <code>url</code> of a live invitation let whoever holds them join this server, so they are only returned to callers who may create invitations.',
    capabilities: ['Invitations.Read'],
  })
  async queryInvitations(@Query() query: QueryInvitationDto, @CurrentUser() user: User): Promise<[CloudInvitation[], number]> {
    let invitations: CloudInvitation[]
    let count: number

    try {
      [invitations, count] = await this.invitationService.query(query)
    } catch (error) {
      throw asHttpError(error)
    }

    return [mayCreateInvitations(user) ? invitations : invitations.map(withoutCode), count]
  }

  /**
   * Create a new invitation.
   */
  @Post('/')
  @StandardEndpoint({
    summary: 'Create a new invitation.',
    description: 'Creates a single-use invitation granting the given role. Requires the cloud account JWT header of the Cardinal account that owns this server: the first invitation this server ever creates issues its invitations credential from Cardinal Cloud, which only the server owner can do, and a create is also what issues a new credential when Cardinal Cloud has stopped honouring the stored one.<br /><br />With <code>targetPublicUserId</code> the invitation is addressed to that one Cardinal account instead of being a shareable link: Cardinal Cloud emails the account a code to enter when signing in to this server, and the response carries no <code>shortcode</code> and no <code>url</code> because a direct invitation has neither.',
    capabilities: ['Invitations.Create'],
    cloudUserHeader: true,
    errors: {
      400: [
        'The cloud account JWT header is missing',
        'Cardinal Cloud no longer accepts this server\'s invitations credential and refused the one issued to replace it; the body carries the code <code>invitations_credential_refused</code>',
      ],
      403: [
        'The cloud account JWT header is not the server owner\'s Cardinal account',
        'This server holds no invitations credential yet and the caller is not its owner',
      ],
    },
  })
  @ApiNotFoundResponse({
    description: 'No Cardinal account can be invited under the given <code>targetPublicUserId</code>. The body carries the code <code>target_unavailable</code> and deliberately says no more.',
  })
  @ApiConflictResponse({
    description: 'The creation was refused. The body carries a code: <code>no_seats_available</code> when every seat on this server is taken, so the invitee could not join; or the cloud\'s own, such as <code>daily_invitation_limit</code> when the account has created 20 invitations in the trailing 24 hours.',
  })
  async createInvitation(
    @Body() createInvitationsDto: CreateInvitationDto,
    @Req() req,
  ): Promise<CloudInvitation> {
    const cloudJwt = getCardinalTolkienFromHeaders(req.headers)

    if (!cloudJwt) {
      throw new BadRequestException('A Cardinal Cloud account token is required to create an invitation.')
    }

    if (!req.cardinalUser || !await this.isServerOwnersCloudAccount(cloudJwt)) {
      throw new ForbiddenException('Invitations can only be created while signed in with the Cardinal account that owns this server.')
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

  /*
   * The cloud account on the request only resolves when it is linked to an account here, which on
   * its own says nothing about whose it is.
   */
  private async isServerOwnersCloudAccount(cloudJwt: string): Promise<boolean> {
    let cloudUserId: string | undefined

    try {
      cloudUserId = (getJWTPayload(cloudJwt) as CloudUserJWTPayload).sub
    } catch {
      return false
    }

    const owner = await this.userService.getServerOwner()

    return !!owner?.cardinalId && owner.cardinalId === cloudUserId
  }
}

// The code and link of a live invitation are as good as the invitation itself to whoever reads them
function mayCreateInvitations(user: User): boolean {
  const granted = (user?.roles || []).flatMap((assignment) => getMediaServerRole(assignment.role as MediaServerRoleName)?.capabilities || [])

  return hasCapabilities<MediaServerCapability>(['Invitations.Create'], granted)
}

function withoutCode(invitation: CloudInvitation): CloudInvitation {
  const redacted = { ...invitation }
  delete redacted.shortcode
  delete redacted.url
  return redacted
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
