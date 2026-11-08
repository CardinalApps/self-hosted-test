import { Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common'
import { ModuleRef } from '@nestjs/core'
import { SchedulerRegistry } from '@nestjs/schedule'
import { getDefaultSettings, uptimeIntervalSeconds } from '@cardinalapps/app-settings/dist/cjs'

import { AppService } from '../app/app.service'
import { DatabaseService } from '../database/database.service'
import { EventService } from '../event/event.service'
import { SettingsService } from '../settings/settings.service'
import { SettingsChangedEventPayload, SettingsEvents } from '../settings/events'
import { SettingName } from '../settings/types'

import { CardinalApp } from '../../utils/apps'
import { OPTIONS } from '../../utils/options'
import { INSTANCE_MISMATCH, cloudRefusalMessage, credentialKeptMessage } from '../../utils/cloudRefusal'

import { UptimeCloudError, UptimeCloudService, UptimePingPayload } from './uptime-cloud.service'
import { UptimeTokenRefresher } from './uptime-token-refresher'

export const ENABLE_UPTIME = 'enable_uptime'
export const UPTIME_PING_INTERVAL = 'uptime_ping_interval'
export const UPTIME_GRACE_PERIOD = 'uptime_grace_period'
export const UPTIME_RECOVERY_EMAIL = 'uptime_recovery_email'
export const SERVER_NAME = 'server_name'

// The name the ping timer is registered under with Nest's scheduler
export const UPTIME_PING_TIMER = 'uptime-ping'

// The intake server's code for "this account does not have access to Uptime"
export const NOT_ENTITLED = 'not_entitled'

// The cloud IDP's code for "this account has no approved access to Uptime yet"
export const SERVICE_ACCESS_REQUIRED = 'service_access_required'

/*
 * Retry cadence for a refusal that only somebody else can clear: an approval. Never retrying would
 * leave an approval taking effect only on the next restart, and a backoff schedule would spend
 * hours knocking on a door that has already been answered.
 */
export const SLOW_RETRY_MS = 15 * 60 * 1000

// Refused mints that are the cloud having a bad minute rather than an answer about this account
const TRANSIENT_MINT_STATUSES = [408, 425, 429]

// Whether a refused mint is the cloud's last word on this account, which is what ends a held-open wait
function isFinalMintRefusal(status: number): boolean {
  return status < 500 && !TRANSIENT_MINT_STATUSES.includes(status)
}

// What a server with no name of its own calls itself in the cloud's emails
const UNNAMED_SERVER = 'Cardinal Media Server'

const SETTING_DEFAULTS = getDefaultSettings('admin', 'en', 'media_server')

export type UptimeLastError = {
  at: string,
  message: string,
}

export type UptimeStatus = {
  enabled: boolean,
  credential: boolean,
  awaitingAccess: boolean,
  lastAcknowledgedAt: string | null,
  lastError: UptimeLastError | null,
  nextPingAt: string | null,
  pingIntervalSeconds: number,
  gracePeriodSeconds: number,
  recoveryEmail: boolean,
  tokenExpiresAt: string | null,
}

// What could not be said to the cloud while turning Uptime off. Never a failure: the service is off
// on this server either way, and the owner is told what the cloud still believes.
export type UptimeDisableResult = {
  warnings: string[],
}

/**
 * Owns the heartbeat: the credential it is sent with, the timer that sends it, and the record of
 * how the last one went.
 *
 * Nothing here decides whether this server is down — the cloud does that, by noticing that the
 * pings stopped. A tick that cannot reach the cloud therefore records the reason and returns; the
 * silence it leaves behind is the message.
 */
@Injectable()
export class UptimeService implements OnApplicationBootstrap, OnApplicationShutdown {
  private pingInFlight = false
  private lastPingAt: Date | null = null
  private manualStop = false
  private pendingEnableJwt: string | null = null
  private retryTimer: NodeJS.Timeout | null = null

  // The slow-retry cadence, mutable so tests do not have to wait out a real 15 minutes
  static slowRetryMs = SLOW_RETRY_MS

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly settingsService: SettingsService,
    private readonly eventService: EventService,
    private readonly cloudService: UptimeCloudService,
    private readonly tokenRefresher: UptimeTokenRefresher,
    private readonly schedulerRegistry: SchedulerRegistry,
    private readonly moduleRef: ModuleRef,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    this.eventService.subscribePrivate(this, SettingsEvents.CHANGED, (payload: SettingsChangedEventPayload) => {
      void this.handleSettingsChanged(payload?.names ?? [])
    })

    /* The setting says the owner asked for Uptime, not that this server can check in: a queued
       server has the setting on and no credential. The admin's cloud JWT does not survive a
       restart, so nothing is retried here — the setting stays on, which is what keeps the Admin
       app showing the wait and asking again. */
    if (await this.isEnabled() && await this.hasCredential()) {
      await this.startTimer()
    }
  }

  onApplicationShutdown(): void {
    this.manualStop = true
    this.cancelSlowRetry()
    this.stopTimer()
  }

  /**
   * Mints an Uptime credential with the admin's cloud JWT, turns the service on, and sends the
   * first heartbeat so the cloud has something to measure the next silence against.
   */
  async enable(cloudJwt: string): Promise<void> {
    // Asking for Uptime clears any earlier switch-off, which is what a pending retry checks
    this.manualStop = false

    const response = await this.cloudService.mintServerToken(cloudJwt)
    const body = await response.json().catch(() => null)

    if (response.status === 201 && body?.serverToken) {
      await this.acceptServerToken(body.serverToken)
      return
    }

    /*
     * The cloud files the account's access request as it refuses, so the refusal is already the
     * queue entry. Hold the enable open and keep asking rather than dropping the owner back to a
     * switch they have to remember to flip again once the approval lands.
     */
    if (response.status === 403 && body?.code === SERVICE_ACCESS_REQUIRED) {
      this.pendingEnableJwt = cloudJwt
      await this.recordEnableIntent(true)
      this.scheduleSlowRetry()
      Logger.log('Uptime is waiting on cloud service access approval', 'Uptime')
    }

    throw new UptimeCloudError(
      cloudRefusalMessage(body, `Cloud IDP returned ${response.status} while issuing an Uptime credential`),
      response.status,
      body?.code,
    )
  }

  // Stores a freshly minted credential, turns the service on, and starts checking in
  private async acceptServerToken(serverToken: string): Promise<void> {
    this.pendingEnableJwt = null
    this.cancelSlowRetry()
    await this.databaseService.saveOption(OPTIONS.UPTIME_SERVER_TOKEN.name, serverToken)
    this.tokenRefresher.clear()
    await this.settingsService.set(CardinalApp.ADMIN, { [ENABLE_UPTIME]: true })
    await this.startTimer()

    Logger.log('Uptime enabled', 'Uptime')

    await this.pingNow()
  }

  /*
   * Re-attempts a mint the cloud refused for want of access, with the JWT the admin turned Uptime
   * on with. That JWT is short-lived and an approval is not, so most of these attempts are made
   * with a token the cloud will no longer take.
   */
  private async retryPendingEnable(): Promise<void> {
    const cloudJwt = this.pendingEnableJwt

    if (!cloudJwt) {
      return
    }

    let response: Response

    try {
      response = await this.cloudService.mintServerToken(cloudJwt)
    } catch (err) {
      Logger.warn(`Could not reach the cloud IDP while waiting on Uptime approval: ${errorMessage(err)}`, 'Uptime')
      this.scheduleSlowRetry()
      return
    }

    const body = await response.json().catch(() => null)

    if (response.status === 201 && body?.serverToken) {
      await this.acceptServerToken(body.serverToken)
      return
    }

    if (response.status === 403 && body?.code === SERVICE_ACCESS_REQUIRED) {
      this.scheduleSlowRetry()
      return
    }

    /* An approval can be days away, so only the cloud actually answering about this account ends
     * the wait. A 5xx or a rate limit is the cloud having a bad minute, and giving up on one of
     * those would leave the eventual approval with nobody waiting for it.
     */
    if (!isFinalMintRefusal(response.status)) {
      Logger.warn(`The cloud IDP returned ${response.status} while waiting on Uptime approval; still waiting`, 'Uptime')
      this.scheduleSlowRetry()
      return
    }

    this.pendingEnableJwt = null

    /* An answer about the account is the one thing that settles it: the owner asked for something
       this account may not have. */
    if (body?.code === NOT_ENTITLED) {
      await this.recordEnableIntent(false)
      Logger.warn('Stopped waiting on Uptime approval: this Cardinal account may not use Uptime', 'Uptime')
      return
    }

    /* Anything else is the cloud turning down the token this was asked with rather than the
       account: the admin's JWT is good for minutes and an approval takes days. The owner's ask
       stands, so the setting stays on and the enable is finished from the Admin app, which holds
       a JWT that has not expired. */
    Logger.warn(
      `The stored Cardinal Cloud token can no longer mint an Uptime credential (${response.status}); waiting for the Admin app to finish turning Uptime on`,
      'Uptime',
    )
  }

  /*
   * Records that the owner asked for Uptime, in the one place the Admin app looks. There is no
   * credential to check in with yet, so this is all that moves: the switch would otherwise be the
   * only way out of the queue.
   */
  private async recordEnableIntent(enabled: boolean): Promise<void> {
    await this.settingsService.set(CardinalApp.ADMIN, { [ENABLE_UPTIME]: enabled })
  }

  private scheduleSlowRetry(): void {
    if (this.retryTimer || this.manualStop) {
      return
    }

    this.retryTimer = setTimeout(() => {
      this.retryTimer = null
      void this.retryPendingEnable()
    }, UptimeService.slowRetryMs)
  }

  private cancelSlowRetry(): void {
    if (this.retryTimer) {
      clearTimeout(this.retryTimer)
      this.retryTimer = null
    }
  }

  /**
   * Turns Uptime off. The pause comes first and on purpose: without it the cloud would read the
   * heartbeats simply stopping as this server going down, and email the owner about it.
   *
   * Every cloud step is best effort. This server's own state is turned off regardless, and whatever
   * could not be said to the cloud comes back as a warning.
   */
  async disable(cloudJwt?: string): Promise<UptimeDisableResult> {
    const warnings: string[] = []

    /* Ends a wait on an approval as well as a running service: the owner switching Uptime off is
       an answer of its own, and `manualStop` is what keeps a retry already in flight from
       scheduling itself again behind this. */
    this.manualStop = true
    this.pendingEnableJwt = null
    this.cancelSlowRetry()

    if (await this.hasCredential()) {
      try {
        const instanceId = await this.databaseService.getOption(OPTIONS.INSTANCE_ID.name)
        const response = await this.cloudService.pause(instanceId as string)

        if (response.status !== 204 && response.status !== 200) {
          warnings.push(`Cardinal Cloud returned ${response.status} when told that Uptime was turned off here.`)
        }
      } catch (err) {
        warnings.push(`Could not tell Cardinal Cloud that Uptime was turned off here: ${errorMessage(err)}`)
      }

      if (cloudJwt) {
        try {
          const response = await this.cloudService.revokeServerToken(cloudJwt)

          if (response.status >= 400 && response.status !== 404) {
            const body = await response.json().catch(() => null)
            warnings.push(body?.code === INSTANCE_MISMATCH
              ? credentialKeptMessage('Uptime')
              : `Cardinal Cloud returned ${response.status} while revoking the Uptime credential.`)
          }
        } catch (err) {
          warnings.push(`Could not revoke the Uptime credential with Cardinal Cloud: ${errorMessage(err)}`)
        }
      }
    }

    await this.databaseService.saveOption(OPTIONS.UPTIME_SERVER_TOKEN.name, '')
    this.tokenRefresher.clear()
    await this.settingsService.set(CardinalApp.ADMIN, { [ENABLE_UPTIME]: false })
    this.stopTimer()
    await this.databaseService.saveOption(OPTIONS.UPTIME_LAST_ACK_AT.name, '')
    await this.databaseService.saveOption(OPTIONS.UPTIME_LAST_ERROR.name, '')
    this.lastPingAt = null

    Logger.log('Uptime disabled', 'Uptime')

    return { warnings }
  }

  /**
   * Whether a heartbeat asked for by hand would have anything to send: the owner has Uptime on and
   * this server holds a credential to send it with. A queued server has the first and not the
   * second.
   */
  async isCheckInAvailable(): Promise<boolean> {
    return await this.isEnabled() && await this.hasCredential()
  }

  /**
   * Sends one heartbeat and records how it went. Never throws: a tick that fails is a fact about
   * this server's connection to the cloud, not a fault in the request that triggered it.
   */
  async pingNow(): Promise<void> {
    if (this.pingInFlight) {
      return
    }

    this.pingInFlight = true

    try {
      if (!await this.hasCredential()) {
        return
      }

      this.lastPingAt = new Date()

      const response = await this.cloudService.ping(await this.buildPingPayload())

      if (response.status === 202) {
        await this.recordAcknowledgement(response.body)
        return
      }

      await this.recordError(describeRefusal(response.status, response.body))
    } catch (err) {
      await this.recordError(errorMessage(err))
    } finally {
      this.pingInFlight = false
    }
  }

  /**
   * The whole picture the Admin app draws Uptime from.
   */
  async getStatus(): Promise<UptimeStatus> {
    const pingIntervalSeconds = uptimeIntervalSeconds(await this.setting(UPTIME_PING_INTERVAL))
    const lastAcknowledgedAt = await this.databaseService.getOption(OPTIONS.UPTIME_LAST_ACK_AT.name)
    const tokenExpiresAt = await this.tokenRefresher.getServerTokenExpiry()
    const enabled = await this.isEnabled()
    const credential = await this.hasCredential()

    return {
      enabled,
      credential,
      /* The owner has asked for Uptime and this server has nothing to check in with. Nobody here
         can mint the credential — only an admin's cloud account can — so this is what the Admin app
         finishes the enable from once the access is granted. */
      awaitingAccess: enabled && !credential,
      lastAcknowledgedAt: (lastAcknowledgedAt as string) || null,
      lastError: await this.getLastError(),
      nextPingAt: this.lastPingAt && this.isTimerRunning()
        ? new Date(this.lastPingAt.getTime() + pingIntervalSeconds * 1000).toISOString()
        : null,
      pingIntervalSeconds,
      gracePeriodSeconds: uptimeIntervalSeconds(await this.setting(UPTIME_GRACE_PERIOD)),
      recoveryEmail: await this.setting(UPTIME_RECOVERY_EMAIL) === true,
      tokenExpiresAt: tokenExpiresAt?.toISOString() ?? null,
    }
  }

  /*
   * The interval is an ordinary setting, so it changes without going through this module. A running
   * timer is rebuilt on the new period; a stopped one stays stopped, since only a mint can start it.
   */
  private async handleSettingsChanged(names: string[]): Promise<void> {
    if (!names.includes(UPTIME_PING_INTERVAL) || !this.isTimerRunning()) {
      return
    }

    await this.startTimer()
  }

  private async buildPingPayload(): Promise<UptimePingPayload> {
    return {
      instanceId: await this.instanceId(),
      serverName: (await this.setting(SERVER_NAME) as string) || UNNAMED_SERVER,
      serverVersion: this.serverVersion(),
      pingIntervalSeconds: uptimeIntervalSeconds(await this.setting(UPTIME_PING_INTERVAL)),
      gracePeriodSeconds: uptimeIntervalSeconds(await this.setting(UPTIME_GRACE_PERIOD)),
      recoveryEmail: await this.setting(UPTIME_RECOVERY_EMAIL) === true,
    }
  }

  private async recordAcknowledgement(body: unknown): Promise<void> {
    const receivedAt = (body as { receivedAt?: string })?.receivedAt

    await this.databaseService.saveOption(
      OPTIONS.UPTIME_LAST_ACK_AT.name,
      isIsoDate(receivedAt) ? receivedAt : new Date().toISOString(),
    )
    await this.databaseService.saveOption(OPTIONS.UPTIME_LAST_ERROR.name, '')
  }

  private async recordError(message: string): Promise<void> {
    Logger.warn(`Uptime ping failed: ${message}`, 'Uptime')

    await this.databaseService.saveOption(
      OPTIONS.UPTIME_LAST_ERROR.name,
      JSON.stringify({ at: new Date().toISOString(), message }),
    )
  }

  private async getLastError(): Promise<UptimeLastError | null> {
    const stored = await this.databaseService.getOption(OPTIONS.UPTIME_LAST_ERROR.name)

    if (!stored) {
      return null
    }

    try {
      const parsed = JSON.parse(stored as string)
      return parsed?.at && parsed?.message ? { at: parsed.at, message: parsed.message } : null
    } catch {
      return null
    }
  }

  private async startTimer(): Promise<void> {
    this.stopTimer()

    const seconds = uptimeIntervalSeconds(await this.setting(UPTIME_PING_INTERVAL))
    const timer = setInterval(() => void this.pingNow(), seconds * 1000)

    this.schedulerRegistry.addInterval(UPTIME_PING_TIMER, timer)
  }

  private stopTimer(): void {
    if (this.isTimerRunning()) {
      this.schedulerRegistry.deleteInterval(UPTIME_PING_TIMER)
    }
  }

  private isTimerRunning(): boolean {
    return this.schedulerRegistry.doesExist('interval', UPTIME_PING_TIMER)
  }

  private async isEnabled(): Promise<boolean> {
    return await this.setting(ENABLE_UPTIME) === true
  }

  private async hasCredential(): Promise<boolean> {
    return !!await this.databaseService.getOption(OPTIONS.UPTIME_SERVER_TOKEN.name)
  }

  /*
   * A setting the owner has never touched has no row, so the package's own default stands in rather
   * than a second copy of it kept here.
   */
  private async setting(name: string): Promise<unknown> {
    const value = await this.settingsService.get(CardinalApp.ADMIN, name as SettingName)

    return value === null || value === undefined ? SETTING_DEFAULTS[name] : value
  }

  /*
   * AppService is not exported by an importable module, so it is resolved rather than injected -
   * the same way the telemetry census reaches it.
   */
  private appService(): AppService | null {
    try {
      return this.moduleRef.get(AppService, { strict: false })
    } catch {
      return null
    }
  }

  private async instanceId(): Promise<string> {
    await this.appService()?.ensureInstanceId()

    return await this.databaseService.getOption(OPTIONS.INSTANCE_ID.name) as string
  }

  private serverVersion(): string {
    return this.appService()?.getMediaServerVersion() || 'Unknown'
  }
}

// The refusals the intake server can answer a heartbeat with, in the owner's words
function describeRefusal(status: number, body: unknown): string {
  const code = (body as { code?: string })?.code
  const message = (body as { message?: string })?.message

  if (status === 403 && code === NOT_ENTITLED) {
    return 'This Cardinal account does not have access to Uptime.'
  }

  if (status === 400) {
    return `Cardinal Cloud rejected the check-in: ${message || 'the request was not understood'}.`
  }

  if (status === 401) {
    return 'Cardinal Cloud rejected this server\'s Uptime credential.'
  }

  if (status === 429) {
    return 'Cardinal Cloud is receiving too many check-ins from this server.'
  }

  return `Cardinal Cloud returned ${status} for this server's check-in.`
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

function isIsoDate(value: unknown): value is string {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value))
}
