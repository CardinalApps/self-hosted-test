import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Param,
  NotFoundException,
} from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'

import { PersonalAccessTokenService } from './personal-access-token.service'
import { CreatePersonalAccessTokenDto } from './dtos/CreatePersonalAccessToken.dto'
import { UserTokenParamsDto, UserTokensParamsDto } from './dtos/PersonalAccessTokenParams.dto'

import { CurrentUser } from '../../../decorators/CurrentUser.decorator'
import { StandardEndpoint } from '../../../decorators/StandardEndpoint.decorator'
import { User } from '../user.entity'

@Controller('/users/:id/personal-access-tokens')
@ApiTags('Personal Access Tokens')
export class PersonalAccessTokenController {
  constructor(
    private readonly personalAccessTokenService: PersonalAccessTokenService,
  ) {}

  /**
   * List a user's personal access tokens.
   */
  @Get('/')
  @StandardEndpoint({
    summary: "List a user's personal access tokens.",
    description: 'Token secrets are shown once, when the token is created, and are never returned again.',
    capabilities: ['PersonalAccessTokens.Read'],
    allowPersonalAccessToken: false,
  })
  async listTokens(@Param() { id }: UserTokensParamsDto) {
    await this.requireUser(id)

    const tokens = await this.personalAccessTokenService.listForUser(id)

    return tokens.map((token) => this.personalAccessTokenService.toPublicShape(token))
  }

  /**
   * Create a personal access token for a user.
   */
  @Post('/')
  @StandardEndpoint({
    summary: 'Create a personal access token for a user.',
    description: 'The response carries the token secret. It is not stored and cannot be shown again.',
    capabilities: ['PersonalAccessTokens.Create'],
    allowPersonalAccessToken: false,
    errors: {
      400: ['The expiry is not a valid ISO 8601 date'],
    },
  })
  async createToken(
    @Param() { id }: UserTokensParamsDto,
    @Body() createPersonalAccessTokenDto: CreatePersonalAccessTokenDto,
    @CurrentUser() currentUser: User,
  ) {
    const owner = await this.requireUser(id)
    const { label, expiresAt } = createPersonalAccessTokenDto

    const { token, secret } = await this.personalAccessTokenService.create(
      owner,
      label,
      expiresAt ? new Date(expiresAt) : null,
      currentUser,
    )

    return {
      ...this.personalAccessTokenService.toPublicShape(token),
      secret,
    }
  }

  /**
   * Revoke a personal access token.
   */
  @Delete(':tokenId')
  @StandardEndpoint({
    summary: 'Revoke a personal access token.',
    capabilities: ['PersonalAccessTokens.Delete'],
    allowPersonalAccessToken: false,
  })
  async revokeToken(@Param() { id, tokenId }: UserTokenParamsDto): Promise<boolean> {
    await this.requireUser(id)

    const revoked = await this.personalAccessTokenService.revoke(id, tokenId)

    if (!revoked) {
      throw new NotFoundException()
    }

    return revoked
  }

  private async requireUser(userId: string): Promise<User> {
    const user = await this.personalAccessTokenService.getUser(userId)

    if (!user) {
      throw new NotFoundException()
    }

    return user
  }
}
