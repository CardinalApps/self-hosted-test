import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common'
import { ApiAcceptedResponse, ApiTags } from '@nestjs/swagger'

import { StandardEndpoint } from '../../decorators/StandardEndpoint.decorator'
import { OriginApp } from '../../decorators/OriginApp'
import { CardinalApp } from '../../utils/apps'

import { TelemetryService } from './telemetry.service'
import { IngestTelemetryEventsDto } from './dtos/IngestTelemetryEvents.dto'

@Controller('telemetry')
@ApiTags('Telemetry')
export class TelemetryController {
  constructor(private readonly telemetryService: TelemetryService) {}

  /**
   * Receives telemetry events from a Cardinal client app.
   *
   * The endpoint keeps normal authentication because it sits on the user's own
   * Media Server, where the token is what stops anything else on the network
   * posting junk into it. It nevertheless never reads who is signed in: no user
   * is attached to an event and `request.user` is not consulted. The anonymity
   * boundary is this server's egress to Cardinal, not this hop.
   */
  @Post()
  @HttpCode(HttpStatus.ACCEPTED)
  @StandardEndpoint({
    summary: 'Submit telemetry events.',
    description: 'Accepted and forwarded only while the server-wide telemetry setting is on, otherwise discarded. Always answers 202.',
  })
  @ApiAcceptedResponse({ description: 'The events were accepted for forwarding.' })
  ingest(
    @OriginApp() app: CardinalApp,
    @Body() body: IngestTelemetryEventsDto,
  ): void {
    this.telemetryService.ingestClientEvents(app, body.events)
  }
}
