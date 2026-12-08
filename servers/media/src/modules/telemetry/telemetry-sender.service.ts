import { Injectable, Logger } from '@nestjs/common'

import { SettingsService } from '../settings/settings.service'
import { CardinalApp } from '../../utils/apps'

import { postToIntake } from './intake'
import { TelemetryErrorCode, isTelemetryErrorCode } from './error-codes'
import { CensusPayload, TelemetryEvent, TelemetryEventType } from './types'

export const TELEMETRY_SETTING = 'telemetry'

const EVENTS_ENDPOINT = '/telemetry'
const CENSUS_ENDPOINT = '/telemetry/census'

/**
 * The only thing in the Media Server that talks to Cardinal about telemetry.
 *
 * Every send is gated on the setting, read fresh, and is fire-and-forget: a
 * send that fails is dropped, never queued and never retried. Nothing is
 * buffered between sends.
 */
@Injectable()
export class TelemetrySenderService {
  constructor(private readonly settingsService: SettingsService) {}

  async sendEvents(events: TelemetryEvent[]): Promise<void> {
    if (!events.length) {
      return
    }

    await this.post(EVENTS_ENDPOINT, { events })
  }

  /**
   * A census that cannot be delivered is reported over the events endpoint,
   * which is a separate route and may well still be answering.
   */
  async sendCensus(census: CensusPayload): Promise<void> {
    if (!await this.post(CENSUS_ENDPOINT, census)) {
      await this.reportError(TelemetryErrorCode.CENSUS_SEND_FAILED)
    }
  }

  /**
   * Reports a failure as a code. The parameter type is the enum itself, so a
   * message cannot be passed without a cast, and the runtime guard closes the
   * cast.
   */
  async reportError(code: TelemetryErrorCode): Promise<void> {
    if (!isTelemetryErrorCode(code)) {
      return
    }

    await this.post(EVENTS_ENDPOINT, {
      events: [{ type: TelemetryEventType.ERROR, props: { code } }],
    })
  }

  private async isEnabled(): Promise<boolean> {
    return await this.settingsService.get(CardinalApp.ADMIN, TELEMETRY_SETTING) === true
  }

  // Resolves to whether the payload was delivered; never throws
  private async post(
    endpoint: typeof EVENTS_ENDPOINT | typeof CENSUS_ENDPOINT,
    body: Record<string, unknown>,
  ): Promise<boolean> {
    if (!await this.isEnabled()) {
      return false
    }

    try {
      await postToIntake(endpoint, body)
      return true
    } catch (error) {
      Logger.debug(`Could not send telemetry: ${error?.message ?? error}`, 'Telemetry')
      return false
    }
  }
}
