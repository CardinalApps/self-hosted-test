import {
  OutboundRequestError,
  describeError,
  failureReason,
  requestTarget,
  retryOutbound,
} from './outbound'

// A connection-level failure exactly as undici raises one
function fetchFailed(cause: unknown): TypeError {
  return Object.assign(new TypeError('fetch failed'), { cause })
}

function coded(code: string, message: string): Error {
  return Object.assign(new Error(message), { code })
}

describe('requestTarget', () => {
  it('names the method, the host and the path', () => {
    expect(requestTarget('PUT', 'https://gateway.test/s/session-1/manifests/backup-1/snap.zst'))
      .toBe('PUT gateway.test/s/session-1/manifests/backup-1/snap.zst')
  })

  it('drops the query, where the tokens and upload ids travel', () => {
    const target = requestTarget('PUT', 'https://gateway.test/s/session-1/blobs/abc?partNumber=2&uploadId=secret')

    expect(target).toBe('PUT gateway.test/s/session-1/blobs/abc')
    expect(target).not.toContain('uploadId')
    expect(target).not.toContain('?')
  })

  it('still says something useful about a url it cannot parse', () => {
    expect(requestTarget('POST', 'not a url?token=secret')).toBe('POST not a url')
  })
})

describe('failureReason', () => {
  it('finds the code undici hides behind a bare fetch failure', () => {
    expect(failureReason(fetchFailed(coded('ECONNRESET', 'socket hang up')))).toBe('ECONNRESET')
  })

  it('reaches into an aggregate of one attempt per address', () => {
    const aggregate = new AggregateError([coded('ENOTFOUND', 'getaddrinfo ENOTFOUND gateway.test')], '')

    expect(failureReason(fetchFailed(aggregate))).toBe('ENOTFOUND')
  })

  it('falls back to the deepest message when nothing carries a code', () => {
    expect(failureReason(fetchFailed(new Error('unable to verify the first certificate'))))
      .toBe('unable to verify the first certificate')
  })

  it('reports an error that is not a transport failure as itself', () => {
    expect(failureReason(new Error('backups.plan.no_config'))).toBe('backups.plan.no_config')
  })

  it('survives a cause that points back at its own error', () => {
    const error = new Error('looping')
    ;(error as { cause?: unknown }).cause = error

    expect(failureReason(error)).toBe('looping')
  })
})

describe('describeError', () => {
  it('says more than the fetch failure a job would otherwise report', () => {
    const described = describeError(fetchFailed(coded('ETIMEDOUT', 'connect timed out')))

    expect(described).toContain('fetch failed')
    expect(described).toContain('ETIMEDOUT')
  })

  it('does not repeat a reason the message already carries', () => {
    expect(describeError(new OutboundRequestError('PUT gateway.test/s/1/manifests/x', 'ECONNRESET')))
      .toBe('PUT gateway.test/s/1/manifests/x failed: ECONNRESET')
  })

  it('describes a thrown non-error', () => {
    expect(describeError('nope')).toBe('nope')
  })
})

describe('retryOutbound', () => {
  it('answers with the first attempt that succeeds', async () => {
    const operation = jest.fn(async (attempt: number) => {
      if (attempt < 3) throw new OutboundRequestError('PUT gateway.test/x', 'ECONNRESET')
      return 'done'
    })

    expect(await retryOutbound(operation, { attempts: 3, delayMs: 0 })).toBe('done')
    expect(operation).toHaveBeenCalledTimes(3)
  })

  it('gives up after the attempts it was given, raising the last failure', async () => {
    const operation = jest.fn(async () => {
      throw new OutboundRequestError('PUT gateway.test/x', 'ENOTFOUND')
    })

    await expect(retryOutbound(operation, { attempts: 3, delayMs: 0 })).rejects.toThrow('ENOTFOUND')
    expect(operation).toHaveBeenCalledTimes(3)
  })

  it('does not repeat a request the far end answered', async () => {
    const operation = jest.fn(async () => {
      throw new Error('backups.refused.over_quota')
    })

    await expect(retryOutbound(operation, { attempts: 3, delayMs: 0 })).rejects.toThrow('over_quota')
    expect(operation).toHaveBeenCalledTimes(1)
  })

  it('waits longer before each further attempt', async () => {
    const waits: number[] = []
    const timeout = jest.spyOn(global, 'setTimeout').mockImplementation(((handler: () => void, ms: number) => {
      waits.push(ms)
      handler()
      return 0 as unknown as NodeJS.Timeout
    }) as never)

    const operation = jest.fn(async (attempt: number) => {
      if (attempt < 3) throw new OutboundRequestError('PUT gateway.test/x', 'ECONNRESET')
      return attempt
    })

    await retryOutbound(operation, { attempts: 3, delayMs: 2000 })
    timeout.mockRestore()

    expect(waits).toEqual([2000, 4000])
  })
})
