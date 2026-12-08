import { Readable } from 'stream'

import {
  BYTES_PER_MB,
  TokenBucket,
  resolveUploadLimit,
  throttleUpload,
} from './upload-throttle'

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

async function drain(source: AsyncIterable<Uint8Array>): Promise<number> {
  let total = 0

  for await (const chunk of source) {
    total += chunk.byteLength
  }

  return total
}

describe('the token bucket', () => {
  it('hands out nothing before the budget has had time to refill', async () => {
    const bucket = new TokenBucket(10_000)
    const startedAt = Date.now()

    await bucket.take(5_000)

    expect(Date.now() - startedAt).toBeGreaterThanOrEqual(450)
  })

  it('paces a sequence of takes at the configured rate', async () => {
    const bucket = new TokenBucket(20_000)
    const startedAt = Date.now()

    for (let i = 0; i < 4; i++) {
      await bucket.take(5_000)
    }

    const elapsed = Date.now() - startedAt

    expect(elapsed).toBeGreaterThanOrEqual(900)
    expect(elapsed).toBeLessThan(2_000)
  })

  it('pays for a request larger than the whole budget rather than deadlocking', async () => {
    // Capacity is a fraction of a second's worth, so this can never be covered in one go
    const bucket = new TokenBucket(10_000)
    const startedAt = Date.now()

    await bucket.take(10_000)

    expect(Date.now() - startedAt).toBeGreaterThanOrEqual(950)
  })

  it('shares one budget between concurrent callers rather than giving each its own', async () => {
    const bucket = new TokenBucket(20_000)
    const startedAt = Date.now()

    await Promise.all([
      bucket.take(5_000),
      bucket.take(5_000),
      bucket.take(5_000),
      bucket.take(5_000),
    ])

    // 20,000 bytes at 20,000 B/s is a second, however many callers asked for it
    expect(Date.now() - startedAt).toBeGreaterThanOrEqual(900)
  })

  it('does not bank an unbounded budget while it sits idle', async () => {
    const bucket = new TokenBucket(10_000)

    await sleep(600)

    const startedAt = Date.now()
    await bucket.take(5_000)

    // A full second of idling would otherwise pay for the whole take instantly
    expect(Date.now() - startedAt).toBeGreaterThanOrEqual(200)
  })
})

describe('the throttling transform', () => {
  it('passes every byte through unchanged', async () => {
    const payload = Buffer.from('the quick brown fox'.repeat(100))
    const bucket = new TokenBucket(10 * BYTES_PER_MB)

    const chunks: Buffer[] = []
    for await (const chunk of throttleUpload(Readable.from([payload]), bucket)) {
      chunks.push(Buffer.from(chunk))
    }

    expect(Buffer.concat(chunks).equals(payload)).toBe(true)
  })

  it('holds a stream to the budget it was given', async () => {
    const bucket = new TokenBucket(20_000)
    const source = Readable.from([Buffer.alloc(10_000), Buffer.alloc(10_000)])

    const startedAt = Date.now()
    const total = await drain(throttleUpload(source, bucket))

    expect(total).toBe(20_000)
    expect(Date.now() - startedAt).toBeGreaterThanOrEqual(900)
  })

  it('holds concurrent streams to one shared budget', async () => {
    const bucket = new TokenBucket(20_000)
    const streams = [0, 1, 2, 3].map(() =>
      throttleUpload(Readable.from([Buffer.alloc(5_000)]), bucket))

    const startedAt = Date.now()
    const totals = await Promise.all(streams.map(drain))
    const elapsed = Date.now() - startedAt

    expect(totals.reduce((sum, bytes) => sum + bytes, 0)).toBe(20_000)

    // Four buckets of their own would finish this in a quarter of the time
    expect(elapsed).toBeGreaterThanOrEqual(900)
  })

  it('carries a read failure to the consumer', async () => {
    const failing = new Readable({
      read() {
        this.destroy(new Error('disk went away'))
      },
    })

    await expect(drain(throttleUpload(failing, new TokenBucket(BYTES_PER_MB))))
      .rejects.toThrow('disk went away')
  })
})

describe('resolving the configured limit', () => {
  it('is off when the switch is off, whatever the number says', () => {
    expect(resolveUploadLimit(false, 5)).toBeNull()
    expect(resolveUploadLimit(false, 0)).toBeNull()
  })

  it('is the configured megabytes per second when the switch is on', () => {
    expect(resolveUploadLimit(true, 5)).toBe(5 * BYTES_PER_MB)
    expect(resolveUploadLimit(true, 0.5)).toBe(0.5 * BYTES_PER_MB)
  })

  it('falls back to the shipped rate rather than to no limit at all', () => {
    expect(resolveUploadLimit(true, 0)).toBe(5 * BYTES_PER_MB)
    expect(resolveUploadLimit(true, -1)).toBe(5 * BYTES_PER_MB)
    expect(resolveUploadLimit(true, null)).toBe(5 * BYTES_PER_MB)
    expect(resolveUploadLimit(true, 'nonsense')).toBe(5 * BYTES_PER_MB)
  })

  it('reads a stored value that came back as a string', () => {
    expect(resolveUploadLimit('true', '12')).toBe(12 * BYTES_PER_MB)
  })
})
