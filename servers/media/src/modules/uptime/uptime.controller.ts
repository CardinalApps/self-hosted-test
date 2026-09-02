import {
  BadRequestException,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  InternalServerErrorException,
  Post,
  Req,
} from '@nestjs/common'
import { ApiConflictResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger'

import { UptimeCloudError } from './uptime-cloud.service'
import { UptimeService } from './uptime.service'
import { UptimeDisableResponse, UptimeStatusResponse } from './dtos/UptimeStatusResponse.dto'
import { StandardEndpoint } from '../../decorators/StandardEndpoint.decorator'
import { getCardinalTolkienFromHeaders } from '../../utils/jwt'

@Controller()
@ApiTags('Uptime')
export class UptimeController {
  constructor(
    private readonly uptimeService: UptimeService,
  ) {}

  /**
   * Turns Uptime on. The admin's cloud JWT is required because turning it on
   * issues a long-lived server token from the cloud IDP.
   */
  @Post('/uptime/enable')
  @StandardEndpoint({
    summary: 'Turn Uptime on.',
    description: 'Issues an Uptime credential from Cardinal Cloud for this server and starts checking in. Requires the cloud account JWT header.',
    capabilities: ['ServerSettings.Update'],
    cloudUserHeader: true,
    errors: {
      400: ['The cloud account JWT header is missing'],
      403: ['The cloud account may not use Uptime'],
    },
  })
  @ApiOkResponse({ type: UptimeStatusResponse })
  async enable(@Req() req): Promise<UptimeStatusResponse> {
    const cloudJwt = getCardinalTolkienFromHeaders(req.headers)

    if (!cloudJwt) {
      throw new BadRequestException('A Cardinal Cloud account token is required to turn Uptime on.')
    }

    try {
      await this.uptimeService.enable(cloudJwt)
    } catch (error) {
      // The cloud's own refusals carry the message and the code the Admin app branches on
      if (error instanceof UptimeCloudError && error.status === 403) {
        throw new ForbiddenException({ statusCode: 403, message: error.message, code: error.code })
      }
      throw new InternalServerErrorException(`Could not turn Uptime on: ${error.message}`)
    }

    return await this.uptimeService.getStatus()
  }

  /**
   * Turns Uptime off. Succeeds even when the cloud cannot be reached; whatever
   * could not be said reaches the caller as a warning.
   */
  @Post('/uptime/disable')
  @StandardEndpoint({
    summary: 'Turn Uptime off.',
    description: 'Stops checking in and tells Cardinal Cloud that the silence is deliberate, so it is not reported as an outage. When the cloud account JWT header is present, the Uptime credential is also revoked with Cardinal Cloud.',
    capabilities: ['ServerSettings.Update'],
    cloudUserHeader: true,
  })
  @ApiOkResponse({ type: UptimeDisableResponse })
  async disable(@Req() req): Promise<UptimeDisableResponse> {
    const cloudJwt = getCardinalTolkienFromHeaders(req.headers)

    const { warnings } = await this.uptimeService.disable(cloudJwt || undefined)

    return { ...await this.uptimeService.getStatus(), warnings }
  }

  /**
   * Sends one check-in on the spot, with the credential this server already holds, so no cloud
   * account token is needed. The schedule is left alone: this brings a check-in forward rather than
   * moving the next one.
   */
  @Post('/uptime/check-in')
  @HttpCode(HttpStatus.OK)
  @StandardEndpoint({
    summary: 'Check in now.',
    description: 'Sends one check-in to Cardinal Cloud immediately and answers with the status it left behind. The scheduled check-ins carry on unchanged. A check-in already in flight is not duplicated; the status still comes back.',
    capabilities: ['ServerSettings.Update'],
  })
  @ApiOkResponse({ type: UptimeStatusResponse })
  @ApiConflictResponse({ description: 'Possible reasons: Uptime is not turned on for this server, or this server holds no Uptime credential to check in with.' })
  async checkIn(): Promise<UptimeStatusResponse> {
    if (!await this.uptimeService.isCheckInAvailable()) {
      throw new ConflictException('Uptime is not turned on.')
    }

    await this.uptimeService.pingNow()

    return await this.uptimeService.getStatus()
  }

  /**
   * Returns the live Uptime status for the Admin UI.
   */
  @Get('/uptime/status')
  @StandardEndpoint({
    summary: 'Get the Uptime status.',
    capabilities: ['ServerSettings.Read'],
  })
  @ApiOkResponse({ type: UptimeStatusResponse })
  async status(): Promise<UptimeStatusResponse> {
    return await this.uptimeService.getStatus()
  }
}
