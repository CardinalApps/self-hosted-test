import { Readable, Transform, TransformCallback, pipeline } from 'stream'

// The rest of the app formats byte counts against 1024, so a "MB" here is the same MB the admin
// app shows a backup's size in
export const BYTES_PER_MB = 1024 * 1024

export const DEFAULT_UPLOAD_LIMIT_MB_PER_SECOND = 5

/*
 * Knob. How much of a second's allowance the bucket may hold at once, which is the size of the
 * burst a stream can take after a quiet moment. Small enough that a run cannot open at line speed,
 * large enough that a 64 KiB read is not split into a dozen waits at ordinary rates.
 */
const BURST_SECONDS = 0.25

// Timers are not precise below a few milliseconds, and waking more often than this only burns CPU
const MIN_WAIT_MS = 5

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * A byte allowance that refills with the passage of time. One bucket is shared by every transfer
 * that has to answer to the same limit, so the limit is on their total rather than on each of them.
 *
 * The budget is worked out from the clock when it is asked for rather than topped up by a timer:
 * nothing here has to be started, stopped, or unref'd, and an idle bucket costs nothing.
 */
export class TokenBucket {
  private available = 0
  private readonly capacity: number
  private filledAt = Date.now()

  constructor(readonly bytesPerSecond: number, burstSeconds: number = BURST_SECONDS) {
    this.capacity = bytesPerSecond * burstSeconds
  }

  /**
   * Resolves once this many bytes have been paid for. A request larger than the whole allowance is
   * paid off in instalments rather than refused, so no chunk size can wedge a transfer.
   */
  async take(bytes: number): Promise<void> {
    let owed = bytes

    while (owed > 0) {
      this.refill()

      const paid = Math.min(this.available, owed)
      this.available -= paid
      owed -= paid

      if (owed > 0) {
        await sleep(this.waitFor(owed))
      }
    }
  }

  private refill(): void {
    const now = Date.now()
    const earned = ((now - this.filledAt) / 1000) * this.bytesPerSecond

    // Whatever a long idle period earned above the ceiling is lost, which is what stops a server
    // that has been quiet all night from uploading its next run in one burst
    this.available = Math.min(this.capacity, this.available + earned)
    this.filledAt = now
  }

  private waitFor(owed: number): number {
    const wanted = Math.min(owed, this.capacity)

    return Math.max(MIN_WAIT_MS, Math.ceil(((wanted - this.available) / this.bytesPerSecond) * 1000))
  }
}

/**
 * Passes bytes through at whatever rate the bucket allows. Nothing is buffered here beyond the
 * chunk being paid for: holding the callback is what stops the source reading ahead.
 */
export class UploadThrottle extends Transform {
  constructor(private readonly bucket: TokenBucket) {
    super()
  }

  _transform(chunk: Uint8Array, _encoding: BufferEncoding, callback: TransformCallback): void {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)

    this.bucket.take(bytes.byteLength)
      .then(() => callback(null, bytes))
      .catch(callback)
  }
}

/**
 * Wraps a byte source in a throttle answering to the given bucket. Errors on either side reach the
 * consumer, so a file that cannot be read still fails its own task.
 */
export function throttleUpload(
  source: AsyncIterable<Uint8Array> | Readable,
  bucket: TokenBucket,
): Readable {
  const throttle = new UploadThrottle(bucket)

  // pipeline destroys the throttle with the failure, which is what the consumer is iterating
  pipeline(source as Readable, throttle, () => undefined)

  return throttle
}

/**
 * The rate a run should upload at, in bytes per second, or null for no limit at all.
 *
 * A stored number that makes no sense falls back to the shipped rate rather than to no limit: the
 * switch being on is the admin saying they want their upstream left alone.
 */
export function resolveUploadLimit(enabled: unknown, mbPerSecond: unknown): number | null {
  if (enabled !== true && enabled !== 'true') {
    return null
  }

  const configured = Number(mbPerSecond)
  const rate = Number.isFinite(configured) && configured > 0
    ? configured
    : DEFAULT_UPLOAD_LIMIT_MB_PER_SECOND

  return rate * BYTES_PER_MB
}
