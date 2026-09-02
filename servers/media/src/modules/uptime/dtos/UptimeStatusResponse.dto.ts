import { ApiProperty } from '@nestjs/swagger'

export class UptimeLastErrorResponse {
  @ApiProperty({ description: 'When this server recorded the failure, ISO 8601.' })
  at: string

  @ApiProperty({ description: 'Why the last check-in did not reach Cardinal Cloud.' })
  message: string
}

export class UptimeStatusResponse {
  @ApiProperty({ description: 'Whether Uptime is on for this server.' })
  enabled: boolean

  @ApiProperty({ description: 'Whether this server holds an Uptime credential to check in with.' })
  credential: boolean

  @ApiProperty({ description: 'Whether Uptime is on for this server but no credential has been issued to it yet, so no check-ins are being sent.' })
  awaitingAccess: boolean

  @ApiProperty({ nullable: true, description: 'When Cardinal Cloud last acknowledged a check-in, ISO 8601.' })
  lastAcknowledgedAt: string | null

  @ApiProperty({ type: UptimeLastErrorResponse, nullable: true, description: 'The most recent check-in failure. Cleared by the next check-in that succeeds.' })
  lastError: UptimeLastErrorResponse | null

  @ApiProperty({ nullable: true, description: 'When the next check-in is due, ISO 8601. Null while no check-ins are scheduled.' })
  nextPingAt: string | null

  @ApiProperty({ description: 'How often this server checks in, in seconds.' })
  pingIntervalSeconds: number

  @ApiProperty({ description: 'How long Cardinal Cloud waits after a missed check-in before emailing, in seconds.' })
  gracePeriodSeconds: number

  @ApiProperty({ description: 'Whether Cardinal Cloud also emails once check-ins resume.' })
  recoveryEmail: boolean

  @ApiProperty({ nullable: true, description: 'Expiry of the stored cloud credential, ISO 8601.' })
  tokenExpiresAt: string | null
}

export class UptimeDisableResponse extends UptimeStatusResponse {
  @ApiProperty({
    type: [String],
    description: 'What could not be said to Cardinal Cloud while turning Uptime off. Uptime is off on this server either way; a non-empty list means the cloud may not know yet.',
  })
  warnings: string[]
}
