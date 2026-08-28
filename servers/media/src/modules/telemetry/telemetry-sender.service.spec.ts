import { TelemetrySenderService } from './telemetry-sender.service'
import { TelemetryErrorCode } from './error-codes'
import { TelemetryEventType } from './types'
import { postToIntake } from './intake'

jest.mock('./intake', () => ({
  postToIntake: jest.fn(),
}))

const postMock = postToIntake as jest.Mock

function createSender(settingValue: unknown = true) {
  const settingsService = { get: jest.fn().mockResolvedValue(settingValue) }
  const sender = new TelemetrySenderService(settingsService as never)
  return { sender, settingsService }
}

const CENSUS = { dimensions: { os_family: 'linux' }, counters: {} } as never

describe('TelemetrySenderService', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  it('sends nothing while the telemetry setting is off', async () => {
    const { sender } = createSender(false)

    await sender.sendEvents([{ type: TelemetryEventType.TELEMETRY_ENABLED }])
    await sender.sendCensus(CENSUS)

    expect(postMock).not.toHaveBeenCalled()
  })

  it('sends nothing while the telemetry setting has never been stored', async () => {
    const { sender } = createSender(null)

    await sender.sendEvents([{ type: TelemetryEventType.TELEMETRY_ENABLED }])

    expect(postMock).not.toHaveBeenCalled()
  })

  it('posts events to the intake telemetry endpoint', async () => {
    const { sender } = createSender()

    await sender.sendEvents([{ type: 'page_view', app: 'music', props: { route: '/album/:id' } } as never])

    expect(postMock).toHaveBeenCalledTimes(1)
    expect(postMock).toHaveBeenCalledWith('/telemetry', {
      events: [{ type: 'page_view', app: 'music', props: { route: '/album/:id' } }],
    })
  })

  it('does not post an empty batch', async () => {
    const { sender } = createSender()

    await sender.sendEvents([])

    expect(postMock).not.toHaveBeenCalled()
  })

  it('posts the census to its own endpoint', async () => {
    const { sender } = createSender()

    await sender.sendCensus(CENSUS)

    expect(postMock).toHaveBeenCalledWith('/telemetry/census', CENSUS)
  })

  it('swallows a failed send and never retries it', async () => {
    const { sender } = createSender()
    postMock.mockRejectedValueOnce(new Error('offline'))

    await expect(sender.sendEvents([{ type: TelemetryEventType.TELEMETRY_ENABLED }])).resolves.toBeUndefined()

    expect(postMock).toHaveBeenCalledTimes(1)
  })

  it('reports an undeliverable census as a code, without retrying the census', async () => {
    const { sender } = createSender()
    postMock.mockRejectedValueOnce(new Error('offline'))

    await sender.sendCensus(CENSUS)

    expect(postMock).toHaveBeenCalledTimes(2)
    expect(postMock).toHaveBeenNthCalledWith(1, '/telemetry/census', CENSUS)
    expect(postMock).toHaveBeenNthCalledWith(2, '/telemetry', {
      events: [{ type: TelemetryEventType.ERROR, props: { code: TelemetryErrorCode.CENSUS_SEND_FAILED } }],
    })
  })

  it('sends an error as its code and nothing else', async () => {
    const { sender } = createSender()

    await sender.reportError(TelemetryErrorCode.CENSUS_SEND_FAILED)

    expect(postMock).toHaveBeenCalledWith('/telemetry', {
      events: [{ type: TelemetryEventType.ERROR, props: { code: TelemetryErrorCode.CENSUS_SEND_FAILED } }],
    })
  })

  it('refuses anything that is not a known error code', async () => {
    const { sender } = createSender()

    await sender.reportError('Cannot read property x of undefined' as never)

    expect(postMock).not.toHaveBeenCalled()
  })
})
