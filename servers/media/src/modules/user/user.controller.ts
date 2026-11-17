import {
  Controller,
  Headers,
  Param,
  Body,
  Get,
  Post,
  MethodNotAllowedException,
  Query,
  Patch,
  UnauthorizedException,
  InternalServerErrorException,
  BadRequestException,
  ForbiddenException,
  ServiceUnavailableException,
  Logger,
} from '@nestjs/common'
import {
  ApiTags,
  ApiExcludeEndpoint,
} from '@nestjs/swagger'

import { UserService } from './user.service'
import { CloudUserLookupError, CloudUserService, UnusableCloudAccountError } from './cloud-user.service'
import { NoSeatsAvailableError, SeatsService } from './seats.service'
import { User } from './user.entity'
import { CreateUser } from './dtos/CreateUser.dto'
import { UpdateUserDto } from './dtos/UpdateUser.dto'
import { GetUserResponse } from './dtos/GetUserResponse.dto'
import { CurrentUser } from '../../decorators/CurrentUser.decorator'
import { StandardEndpoint } from '../../decorators/StandardEndpoint.decorator'

import { getCardinalTolkienFromHeaders } from '../../utils/jwt'
import { GetUsersDto } from './dtos/GetUsers.dto'
import { UpdateUserService } from './update-user.service'

@Controller()
@ApiTags('Users')
export class UserController {
  constructor(
    private readonly userService: UserService,
    private readonly updateUserService: UpdateUserService,
    private readonly cloudUserService: CloudUserService,
    private readonly seatsService: SeatsService,
  ) {}

  /**
   * Returns information about the currently logged in user. Local online
   * accounts must also provide their cloud token.
   * 
   * This may trigger a refresh of the cached cloud user data.
   */
  @Get('/users/current')
  @StandardEndpoint({
    summary: 'Get the currently logged in user.',
    capabilities: ['CurrentUser.Read'],
    cloudUserHeader: true,
  })
  async getCurrentUser(@CurrentUser() localUser: User, @Headers() headers): Promise<GetUserResponse> {
    const cloudUserJWT = getCardinalTolkienFromHeaders(headers)

    // It's an offline account
    if (!localUser?.cardinalId) {
      return {
        localUser: this.userService.cleanseUserObject(localUser),
      }
    }

    // Database cache is sufficient. Requests that carry no cloud token (e.g.
    // personal access tokens) can never refresh, so they always use the cache.
    if (!cloudUserJWT || !await this.cloudUserService.localUserNeedsRefresh(localUser.userId)) {
      return {
        localUser: this.userService.cleanseUserObject(localUser),
        cardinalUser: localUser?.cachedCloudUser,
      }
    }

    // Refresh the cached user data by fetching from the auth servers
    try {
      const refreshedUser = await this.cloudUserService.maybeRefreshCloudUserInDatabase(localUser.userId, cloudUserJWT)
      return {
        localUser: this.userService.cleanseUserObject(localUser),
        cardinalUser: refreshedUser?.cachedCloudUser,
      }
    } catch (error) {
      if (error.message == 405) {
        throw new MethodNotAllowedException()
      }
    }
  }

  /**
   * Update your own user.
   */
  @Patch('/users/current')
  @StandardEndpoint({
    summary: 'Update your own user.',
    capabilities: ['CurrentUser.Update'],
  })
  async updateCurrentUser(
    @Body() updateUserDto: UpdateUserDto,
    @CurrentUser() currentUser: User,
  ): Promise<User> {
    if (updateUserDto.enabled === false) {
      throw new UnauthorizedException('You cannot disable yourself.')
    }

    try {
      return await this.updateUserService.validateAndUpdate(currentUser, currentUser, updateUserDto)
    } catch (error) {
      throw new InternalServerErrorException(error.message)
    }
  }

  /**
   * Returns the server owner, if there is one.
   */
  @Get('/users/owner')
  @StandardEndpoint({
    summary: 'Returns the server owner, if there is one.',
    capabilities: ['Users.Read'],
  })
  async getOwner(): Promise<Partial<User> | null> {
    return await this.userService.getServerOwner()
  }

  /**
   * Returns all active users for this server.
   */
  @Get('/users/active')
  @StandardEndpoint({
    summary: 'Get active Media Server users.',
    capabilities: ['Users.Read'],
  })
  async getActiveUsers(): Promise<User[]> {
    return await this.userService.getActiveUsers()
  }

  /**
   * Returns all users in this server.
   */
  @Get('/users')
  @StandardEndpoint({
    summary: 'Get all users in this server.',
    capabilities: ['Users.Read'],
  })
  async getUsers(@Query() query: GetUsersDto): Promise<[Partial<User>[], number]> {
    return await this.userService.query(query)
  }

  /**
   * Returns the user for the given local user ID.
   */
  @Get('/users/:id')
  @StandardEndpoint({
    summary: 'Get a specific user.',
    capabilities: ['Users.Read'],
  })
  async getUser(@Param('id') id: string): Promise<User | Record<never, never>> {
    return await this.userService.getUserByLocalId(id)
  }

  /**
   * Creates user in the Media Server. These users are stored in the Media
   * Server's database, so technically they are all "local" users, but there is
   * a further distinction that is outlined on:
   * 
   * https://help.cardinalapps.io/guides/cardinal-media-server/accounts
   * 
   * Cloud accounts are not created here - instead the are created by the auth
   * service as a SSO login side effect.
   */
  @Post('/users')
  @StandardEndpoint({
    summary: 'Create a new local Media Server user.',
    capabilities: ['Users.Create'],
    errors: {
      400: ['The role is not one that can be assigned', 'The Cardinal account cannot be verified or cannot use a server'],
      403: ['A user linked to a Cardinal account needs a free seat, and none is left'],
    },
  })
  async createLocalUser(@Body() createUserDto: CreateUser): Promise<User> {
    const create = () => this.userService.createUser({ dto: createUserDto })

    try {
      // A Cardinal-linked user takes a seat, the same as one joining through a sign-in
      return createUserDto.cardinalJWT
        ? await this.seatsService.whileHoldingSeats(create)
        : await create()
    } catch (error) {
      if (error instanceof NoSeatsAvailableError) {
        throw new ForbiddenException(error.message)
      }

      if (error instanceof UnusableCloudAccountError) {
        throw new BadRequestException(error.message)
      }

      if (error instanceof CloudUserLookupError) {
        throw error.cloudAnswered
          ? new BadRequestException(error.message)
          : new ServiceUnavailableException(error.message)
      }

      Logger.error(`Could not create a user: ${error?.stack ?? error}`, 'User')
      throw new InternalServerErrorException('The user could not be created.')
    }
  }

  // TODO can this be deleted? I cannot find any usages of it on the client
  // side, but it comes from a time before RTK APIs so I'm only 99% sure I've
  // tracked down every use. It just maps to the other method above anyway.
  @Post('/user')
  @StandardEndpoint({
    description: '"POST /user" is deprecated. User "POST /users" instead.',
    capabilities: ['Users.Create'],
  })
  @ApiExcludeEndpoint()
  async legacyCreateLocalUser(@Body() createUserDto: CreateUser): Promise<User> {
    Logger.warn('"POST /user" is deprecated. User "POST /users" instead.')
    return await this.createLocalUser(createUserDto)
  }

  /**
   * Update any user.
   */
  @Patch('/users/:id')
  @StandardEndpoint({
    summary: 'Update a user.',
    capabilities: ['Users.Update'],
  })
  async updateUser(
    @Param('id') id,
    @Body() updateUserDto: UpdateUserDto,
    @CurrentUser() currentUser: User,
  ): Promise<User> {
    try {
      const updatingUser = await this.userService.get(id)
      const results = await this.updateUserService.validateAndUpdate(
        updatingUser,
        currentUser,
        updateUserDto,
      )
      return results
    } catch (err) {
      throw new InternalServerErrorException(err.message)
    }
  }
}
