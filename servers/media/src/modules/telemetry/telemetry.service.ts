import { Injectable, Logger } from '@nestjs/common'

import { DatabaseService } from '../database/database.service'
import { EventService } from '../event/event.service'
import { SettingsService } from '../settings/settings.service'
import { SettingsEvents, SettingsChangedEventPayload } from '../settings/events'

import { CardinalApp } from '../../utils/apps'
import { OPTIONS } from '../../utils/options'

import { bucketDuration, utcDay } from './buckets'
import { sanitizeEvents } from './sanitize'
import { TelemetryErrorCode } from './error-codes'
import { TelemetryFactsService } from './telemetry-facts.service'
import { TELEMETRY_SETTING, TelemetrySenderService } from './telemetry-sender.service'
import { CensusDimension, DurationBucket, TelemetryEventType } from './types'

/* Long-lived responses - SSE streams, media range requests, transcodes - say
   nothing about how quickly the server answers a page, so they are left out of
   the timing picture entirely rather than piling up in the slowest bucket. */
const MAX_TIMED_REQUEST = 60_000

/* A client sending the wrong shape does so on every request, so the rejection
   is reported at most this often - one report describes the condition, a report
   per batch would be the flood. */
const REJECTION_REPORT_INTERVAL = 3_600_000

/**
 * Owns everything the Media Server collects, and decides when any of it is sent.
 *
 * While the setting is off nothing is collected: no client event is forwarded,
 * no request is timed, no fact is read and no census is assembled. There are no
 * timers either way - the census rides on request traffic, the same way the
 * Popularity Data Pool batch does.
 */
@Injectable()
export class TelemetryService {
  constructor(
    private readonly settingsService: SettingsService,
    private readonly eventService: EventService,
    private readonly sender: TelemetrySenderService,
    private readonly facts: TelemetryFactsService,
    private readonly databaseService: DatabaseService,
  ) {}

  private enabled = false

  private durations = new Map<DurationBucket, number>()

  // The UTC day the census was last attempted; null until read from the database
  private censusDay: string | null = null

  private censusInFlight = false

  private lastRejectionReport = 0

  async onModuleInit(): Promise<void> {
    this.eventService.subscribePrivate(this, SettingsEvents.CHANGED, (payload: SettingsChangedEventPayload) => {
      if (!payload?.names?.includes(TELEMETRY_SETTING)) {
        return
      }

      this.resolveSetting().catch((error) => {
        Logger.debug(`Could not read the telemetry setting: ${error?.message ?? error}`, 'Telemetry')
      })
    })

    // The value at boot is the baseline, so a restart is not mistaken for an opt-in
    this.enabled = await this.readSetting()
    this.censusDay = (await this.databaseService.getOption(OPTIONS.TELEMETRY_CENSUS_SENT_ON.name) as string) ?? null
  }

  isEnabled(): boolean {
    return this.enabled
  }

  /**
   * Forwards events raised by a client app. The events are reduced to a shape
   * that cannot carry user content first; the calling app is the only thing
   * added.
   */
  ingestClientEvents(app: CardinalApp, events: unknown[]): void {
    if (!this.enabled) {
      return
    }

    const sanitized = sanitizeEvents(events).map((event) => ({ ...event, app }))

    if (!sanitized.length) {
      this.reportRejectedBatch()
      return
    }

    void this.sender.sendEvents(sanitized).catch(() => undefined)
  }

  private reportRejectedBatch(): void {
    if (Date.now() - this.lastRejectionReport < REJECTION_REPORT_INTERVAL) {
      return
    }

    this.lastRejectionReport = Date.now()
    void this.sender.reportError(TelemetryErrorCode.CLIENT_BATCH_REJECTED).catch(() => undefined)
  }

  /**
   * Adds one request to the timing picture. Only the bucket is kept - a
   * duration is never held against the path that produced it.
   */
  recordRequestDuration(milliseconds: number): void {
    if (!this.enabled || milliseconds > MAX_TIMED_REQUEST) {
      return
    }

    const bucket = bucketDuration(milliseconds)
    this.durations.set(bucket, (this.durations.get(bucket) ?? 0) + 1)
  }

  /**
   * Called once per request. Sends the census on the first request of a new UTC
   * day and does nothing at all the rest of the time.
   */
  tick(): void {
    if (!this.enabled || this.censusInFlight || this.censusDay === utcDay()) {
      return
    }

    this.censusInFlight = true
    this.sendCensus()
      .catch((error) => {
        Logger.debug(`Could not assemble the telemetry census: ${error?.message ?? error}`, 'Telemetry')
      })
      .finally(() => {
        this.censusInFlight = false
      })
  }

  /**
   * Records the attempt before making it, in both memory and the database. A
   * census that does not make it out is lost rather than retried, and a restart
   * later the same day does not send a second one.
   */
  private async sendCensus(): Promise<void> {
    const today = utcDay()
    let dimensions: Awaited<ReturnType<TelemetryFactsService['collect']>>

    try {
      dimensions = await this.facts.collect()
    } catch (error) {
      Logger.debug(`Could not collect telemetry facts: ${error?.message ?? error}`, 'Telemetry')
      await this.sender.reportError(TelemetryErrorCode.FACTS_UNAVAILABLE)
      return
    }

    this.censusDay = today
    await this.databaseService.saveOption(OPTIONS.TELEMETRY_CENSUS_SENT_ON.name, today)

    await this.sender.sendCensus({
      dimensions,
      counters: {
        [CensusDimension.REQUEST_DURATION]: this.drainDurations(),
      },
    })
  }

  private drainDurations(): Record<string, number> {
    const counts = Object.fromEntries(this.durations)
    this.durations = new Map()
    return counts
  }

  private async readSetting(): Promise<boolean> {
    return await this.settingsService.get(CardinalApp.ADMIN, TELEMETRY_SETTING) === true
  }

  /**
   * Re-reads the setting after it has been written, and announces the opt-in on
   * the transition into the on state - once per transition, not once per write.
   */
  private async resolveSetting(): Promise<void> {
    const wasEnabled = this.enabled
    this.enabled = await this.readSetting()

    if (!this.enabled) {
      this.durations = new Map()
      return
    }

    if (!wasEnabled) {
      await this.sender.sendEvents([{ type: TelemetryEventType.TELEMETRY_ENABLED }])
    }
  }
}
