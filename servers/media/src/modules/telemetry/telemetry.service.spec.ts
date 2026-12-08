import { getDefaultSettings } from '@cardinalapps/app-settings/dist/cjs'

import { TelemetryService } from './telemetry.service'
import { SettingsEvents } from '../settings/events'
import { CardinalApp } from '../../utils/apps'
import { OPTIONS } from '../../utils/options'
import { CensusDimension, DurationBucket, TelemetryEventType } from './types'
import { TelemetryErrorCode } from './error-codes'

// Lets the fire-and-forget work settle before asserting
async function flush() {
  await new Promise((resolve) => setImmediate(resolve))
  await new Promise((resolve) => setImmediate(resolve))
}

function createService(enabled = true, censusSentOn: string | null = null) {
  const settingsService = { get: jest.fn().mockResolvedValue(enabled) }
  const subscribers: ((payload: unknown) => void)[] = []
  const eventService = {
    subscribePrivate: jest.fn((_instance, type, subscriber) => {
      if (type === SettingsEvents.CHANGED) {
        subscribers.push(subscriber)
      }
    }),
  }
  const sender = {
    sendEvents: jest.fn().mockResolvedValue(undefined),
    sendCensus: jest.fn().mockResolvedValue(undefined),
    reportError: jest.fn().mockResolvedValue(undefined),
  }
  const factsService = {
    collect: jest.fn().mockResolvedValue({ [CensusDimension.OS_FAMILY]: 'linux' }),
  }
  const databaseService = {
    getOption: jest.fn().mockResolvedValue(censusSentOn),
    saveOption: jest.fn().mockResolvedValue(undefined),
  }

  const service = new TelemetryService(
    settingsService as never,
    eventService as never,
    sender as never,
    factsService as never,
    databaseService as never,
  )

  const settingsChanged = (names: string[]) => subscribers.forEach((subscriber) => subscriber({ names }))

  return { service, settingsService, sender, factsService, databaseService, settingsChanged }
}

describe('telemetry opt-in', () => {
  it('is off by default in the shared settings registry', () => {
    expect(getDefaultSettings('admin', 'en', 'media_server').telemetry).toBe(false)
  })
})

describe('TelemetryService', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  it('does not announce the opt-in for an installation that was already opted in at boot', async () => {
    const { service, sender } = createService(true)

    await service.onModuleInit()
    await flush()

    expect(service.isEnabled()).toBe(true)
    expect(sender.sendEvents).not.toHaveBeenCalled()
  })

  it('announces the opt-in once when the setting turns on, and not again', async () => {
    const { service, settingsService, sender, settingsChanged } = createService(false)

    await service.onModuleInit()
    settingsService.get.mockResolvedValue(true)

    settingsChanged(['telemetry'])
    await flush()
    settingsChanged(['telemetry'])
    await flush()

    expect(sender.sendEvents).toHaveBeenCalledTimes(1)
    expect(sender.sendEvents).toHaveBeenCalledWith([{ type: TelemetryEventType.TELEMETRY_ENABLED }])
  })

  it('announces the opt-in again after the setting has been turned off and back on', async () => {
    const { service, settingsService, sender, settingsChanged } = createService(false)

    await service.onModuleInit()

    settingsService.get.mockResolvedValue(true)
    settingsChanged(['telemetry'])
    await flush()

    settingsService.get.mockResolvedValue(false)
    settingsChanged(['telemetry'])
    await flush()

    settingsService.get.mockResolvedValue(true)
    settingsChanged(['telemetry'])
    await flush()

    expect(sender.sendEvents).toHaveBeenCalledTimes(2)
  })

  it('ignores settings writes that do not touch telemetry', async () => {
    const { service, settingsService, settingsChanged } = createService(false)

    await service.onModuleInit()
    settingsService.get.mockClear()

    settingsChanged(['theme', 'server_name'])
    await flush()

    expect(settingsService.get).not.toHaveBeenCalled()
  })

  it('reads the setting from the admin app', async () => {
    const { service, settingsService } = createService(true)

    await service.onModuleInit()

    expect(settingsService.get).toHaveBeenCalledWith(CardinalApp.ADMIN, 'telemetry')
  })

  it('collects nothing and sends nothing while telemetry is off', async () => {
    const { service, sender, factsService } = createService(false)

    await service.onModuleInit()

    service.ingestClientEvents(CardinalApp.MUSIC, [{ type: 'page_view' }])
    service.recordRequestDuration(50)
    service.tick()
    await flush()

    expect(service.isEnabled()).toBe(false)
    expect(sender.sendEvents).not.toHaveBeenCalled()
    expect(sender.sendCensus).not.toHaveBeenCalled()
    expect(factsService.collect).not.toHaveBeenCalled()
  })

  it('forwards sanitized client events tagged with the calling app', async () => {
    const { service, sender } = createService(true)

    await service.onModuleInit()
    service.ingestClientEvents(CardinalApp.MUSIC, [
      { type: 'page_view', props: { route: '/album/:id', title: 'A Private Album' } },
      { type: 'not a valid type' },
    ])
    await flush()

    expect(sender.sendEvents).toHaveBeenCalledWith([
      { type: 'page_view', app: CardinalApp.MUSIC, props: { route: '/album/:id' } },
    ])
  })

  it('sends the census once per UTC day and records that it did', async () => {
    const { service, sender, databaseService } = createService(true)

    await service.onModuleInit()
    service.recordRequestDuration(40)
    service.recordRequestDuration(4_000)

    service.tick()
    await flush()
    service.tick()
    await flush()

    expect(sender.sendCensus).toHaveBeenCalledTimes(1)
    expect(sender.sendCensus).toHaveBeenCalledWith({
      dimensions: { [CensusDimension.OS_FAMILY]: 'linux' },
      counters: {
        [CensusDimension.REQUEST_DURATION]: {
          [DurationBucket.UNDER_100MS]: 1,
          [DurationBucket.UNDER_10S]: 1,
        },
      },
    })
    expect(databaseService.saveOption).toHaveBeenCalledWith(OPTIONS.TELEMETRY_CENSUS_SENT_ON.name, expect.any(String))
  })

  it('does not re-send the census after a restart on a day it was already sent', async () => {
    const today = new Date().toISOString().slice(0, 10)
    const { service, sender } = createService(true, today)

    await service.onModuleInit()
    service.tick()
    await flush()

    expect(sender.sendCensus).not.toHaveBeenCalled()
  })

  it('drops a census that could not be sent rather than retrying it', async () => {
    const { service, sender } = createService(true)
    sender.sendCensus.mockRejectedValueOnce(new Error('offline'))

    await service.onModuleInit()
    service.tick()
    await flush()
    service.tick()
    await flush()

    expect(sender.sendCensus).toHaveBeenCalledTimes(1)
  })

  it('reports a code, and sends no census, when the facts cannot be read', async () => {
    const { service, sender, factsService, databaseService } = createService(true)
    factsService.collect.mockRejectedValueOnce(new Error('database is locked'))

    await service.onModuleInit()
    service.tick()
    await flush()

    expect(sender.sendCensus).not.toHaveBeenCalled()
    expect(sender.reportError).toHaveBeenCalledWith(TelemetryErrorCode.FACTS_UNAVAILABLE)
    expect(databaseService.saveOption).not.toHaveBeenCalled()
  })

  it('reports a code when a client batch is rejected in full', async () => {
    const { service, sender } = createService(true)

    await service.onModuleInit()
    service.ingestClientEvents(CardinalApp.MUSIC, [{ type: 'Played a private file' }])
    await flush()

    expect(sender.sendEvents).not.toHaveBeenCalled()
    expect(sender.reportError).toHaveBeenCalledWith(TelemetryErrorCode.CLIENT_BATCH_REJECTED)
  })

  it('reports a rejected batch at most once an hour, so a broken client cannot flood', async () => {
    const { service, sender } = createService(true)

    await service.onModuleInit()
    service.ingestClientEvents(CardinalApp.MUSIC, [{ type: 'Played a private file' }])
    service.ingestClientEvents(CardinalApp.MUSIC, [{ type: 'Played another private file' }])
    await flush()

    expect(sender.reportError).toHaveBeenCalledTimes(1)
  })

  it('stops timing requests when telemetry is switched off', async () => {
    const { service, settingsService, sender, settingsChanged } = createService(true)

    await service.onModuleInit()
    service.recordRequestDuration(40)

    settingsService.get.mockResolvedValue(false)
    settingsChanged(['telemetry'])
    await flush()

    service.recordRequestDuration(40)
    service.tick()
    await flush()

    expect(sender.sendCensus).not.toHaveBeenCalled()
  })
})
