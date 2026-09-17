import * as fs from 'fs'

const WINDOW_BYTES = 128 * 1024

/**
 * A positional reader over an open file handle with a single sliding window.
 *
 * The container readers jump around a header and must never pull a whole file
 * into memory: a 40 GB remux on an SMB share has to cost a few hundred KB of
 * reads, so every read goes through here and every caller sizes its request
 * from an element header first.
 */
export class ByteSource {
  private window: Buffer = Buffer.alloc(0)
  private windowStart = 0

  // Counts the bytes actually pulled off disk, which the reader specs assert on
  bytesRead = 0

  constructor(private readonly handle: fs.promises.FileHandle, readonly size: number) {}

  // Opens a file and reports its size in one go.
  static async open(absolutePath: string): Promise<ByteSource> {
    const handle = await fs.promises.open(absolutePath, 'r')

    try {
      const stat = await handle.stat()
      return new ByteSource(handle, stat.size)
    } catch (error) {
      await handle.close()
      throw error
    }
  }

  // Builds a source over a buffer already in memory, for synthetic test cases.
  static fromBuffer(buffer: Buffer): ByteSource {
    const source = new ByteSource(null, buffer.length)
    source.window = buffer
    source.windowStart = 0
    return source
  }

  /**
   * Returns a view of up to `length` bytes starting at `position`. The result
   * is shorter than requested only at the end of the file.
   */
  async slice(position: number, length: number): Promise<Buffer> {
    if (length <= 0 || position < 0 || position >= this.size) {
      return Buffer.alloc(0)
    }

    const wanted = Math.min(length, this.size - position)
    const offsetInWindow = position - this.windowStart

    if (offsetInWindow >= 0 && offsetInWindow + wanted <= this.window.length) {
      return this.window.subarray(offsetInWindow, offsetInWindow + wanted)
    }

    if (!this.handle) {
      return Buffer.alloc(0)
    }

    // Anything bigger than the window (an attachment) bypasses it entirely
    if (wanted > WINDOW_BYTES) {
      return this.readAt(position, wanted)
    }

    this.window = await this.readAt(position, Math.min(WINDOW_BYTES, this.size - position))
    this.windowStart = position

    return this.window.subarray(0, Math.min(wanted, this.window.length))
  }

  async close(): Promise<void> {
    if (this.handle) {
      await this.handle.close()
    }
  }

  // The one place that touches the file descriptor.
  private async readAt(position: number, length: number): Promise<Buffer> {
    const buffer = Buffer.alloc(length)
    const { bytesRead } = await this.handle.read(buffer, 0, length, position)

    this.bytesRead += bytesRead

    return bytesRead === length ? buffer : buffer.subarray(0, bytesRead)
  }
}
