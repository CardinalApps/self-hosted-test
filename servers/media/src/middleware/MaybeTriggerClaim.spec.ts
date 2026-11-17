import { MaybeTriggerClaim } from './MaybeTriggerClaim'

describe('MaybeTriggerClaim', () => {
  it('lets the request through when the background claim fails', async () => {
    const unhandled: unknown[] = []
    const onUnhandled = (reason: unknown) => unhandled.push(reason)
    process.on('unhandledRejection', onUnhandled)

    const middleware = new MaybeTriggerClaim(
      { getOption: async () => null } as never,
      { get: async () => 'Server' } as never,
      { claimServerWithCloudIfNotClaimed: async () => { throw new Error('owner cannot be determined') } } as never,
    )
    const next = jest.fn()

    await middleware.use({ headers: { cardinaltolkien: 'a.b.c' } } as never, {}, next)
    await new Promise((resolve) => setImmediate(resolve))
    process.off('unhandledRejection', onUnhandled)

    expect(next).toHaveBeenCalled()
    expect(unhandled).toEqual([])
  })
})
