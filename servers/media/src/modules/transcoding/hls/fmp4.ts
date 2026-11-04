/*
  Reads the fragmented MP4 that FFmpeg writes to a pipe and cuts it into what HLS needs: the
  initialization section (ftyp + moov) and one moof + mdat pair at a time, each with the
  presentation time of its first sample. The session decides which fragments make a segment.
*/

export type Fmp4Fragment = {
  data: Buffer,
  startSeconds: number,
}

export type Fmp4Handlers = {
  onInit: (init: Buffer) => void,
  onFragment: (fragment: Fmp4Fragment) => void,
}

type BoxRange = {
  type: string,
  contentStart: number,
  end: number,
}

function* boxes(buffer: Buffer, start: number, end: number): Generator<BoxRange> {
  let position = start

  while (position + 8 <= end) {
    let size = buffer.readUInt32BE(position)
    const type = buffer.toString('latin1', position + 4, position + 8)
    let headerSize = 8

    if (size === 1) {
      size = Number(buffer.readBigUInt64BE(position + 8))
      headerSize = 16
    } else if (size === 0) {
      size = end - position
    }

    if (size < headerSize) {
      return
    }

    yield { type, contentStart: position + headerSize, end: Math.min(position + size, end) }
    position += size
  }
}

function child(buffer: Buffer, parent: { contentStart: number, end: number }, type: string): BoxRange | undefined {
  for (const box of boxes(buffer, parent.contentStart, parent.end)) {
    if (box.type === type) {
      return box
    }
  }
  return undefined
}

function path(buffer: Buffer, types: string[]): BoxRange | undefined {
  let current: BoxRange | undefined = { type: '', contentStart: 0, end: buffer.length }

  for (const type of types) {
    current = current && child(buffer, current, type)
  }

  return current
}

// The media timescale of the first track, from moov > trak > mdia > mdhd.
export function readTimescale(moov: Buffer): number {
  const mdhd = path(moov, ['moov', 'trak', 'mdia', 'mdhd'])

  if (!mdhd) {
    throw new Error('moov has no mdhd')
  }

  const version = moov[mdhd.contentStart]
  return moov.readUInt32BE(mdhd.contentStart + (version === 1 ? 20 : 12))
}

/**
 * The presentation time of a fragment's first sample: the decode time in tfdt plus that sample's
 * composition offset, which is what a B-frame stream needs to line up with the keyframe times the
 * segment plan was made from.
 */
export function readFragmentStart(moof: Buffer, timescale: number): number {
  const traf = path(moof, ['moof', 'traf'])
  const tfdt = traf && child(moof, traf, 'tfdt')

  if (!tfdt) {
    throw new Error('moof has no tfdt')
  }

  const tfdtVersion = moof[tfdt.contentStart]
  const decodeTime = tfdtVersion === 1
    ? Number(moof.readBigUInt64BE(tfdt.contentStart + 4))
    : moof.readUInt32BE(tfdt.contentStart + 4)

  let compositionOffset = 0
  const trun = child(moof, traf, 'trun')

  if (trun) {
    const version = moof[trun.contentStart]
    const flags = moof.readUIntBE(trun.contentStart + 1, 3)
    const sampleCount = moof.readUInt32BE(trun.contentStart + 4)
    let position = trun.contentStart + 8

    if (flags & 0x1) position += 4
    if (flags & 0x4) position += 4

    if (sampleCount > 0 && flags & 0x800) {
      if (flags & 0x100) position += 4
      if (flags & 0x200) position += 4
      if (flags & 0x400) position += 4
      compositionOffset = version === 0 ? moof.readUInt32BE(position) : moof.readInt32BE(position)
    }
  }

  return (decodeTime + compositionOffset) / timescale
}

export class Fmp4Splitter {
  private chunks: Buffer[] = []
  private buffered = 0
  private initParts: Buffer[] = []
  private timescale = 0
  private pendingMoof: Buffer | null = null
  private pendingStart = 0

  constructor(private readonly handlers: Fmp4Handlers) {}

  push(chunk: Buffer): void {
    this.chunks.push(chunk)
    this.buffered += chunk.length

    for (;;) {
      const header = this.peekHeader()

      if (!header || this.buffered < header.size) {
        return
      }

      this.handle(header.type, this.take(header.size))
    }
  }

  private handle(type: string, box: Buffer): void {
    if (!this.timescale) {
      this.initParts.push(box)

      if (type === 'moov') {
        this.timescale = readTimescale(box)
        this.handlers.onInit(Buffer.concat(this.initParts))
        this.initParts = []
      }
      return
    }

    if (type === 'moof') {
      this.pendingMoof = box
      this.pendingStart = readFragmentStart(box, this.timescale)
    } else if (type === 'mdat' && this.pendingMoof) {
      this.handlers.onFragment({ data: Buffer.concat([this.pendingMoof, box]), startSeconds: this.pendingStart })
      this.pendingMoof = null
    }
    // Anything else (the closing mfra) has no place in a segment
  }

  private peekHeader(): { type: string, size: number } | null {
    if (this.buffered < 8) {
      return null
    }

    const head = this.peek(16)
    const size32 = head.readUInt32BE(0)
    const type = head.toString('latin1', 4, 8)

    if (size32 === 1) {
      return head.length < 16 ? null : { type, size: Number(head.readBigUInt64BE(8)) }
    }

    if (size32 < 8) {
      throw new Error(`Unsupported MP4 box size ${size32} for ${type}`)
    }

    return { type, size: size32 }
  }

  private peek(length: number): Buffer {
    if (this.chunks[0].length >= length || this.chunks.length === 1) {
      return this.chunks[0].subarray(0, length)
    }

    return Buffer.concat(this.chunks, Math.min(length, this.buffered)).subarray(0, length)
  }

  private take(length: number): Buffer {
    const parts: Buffer[] = []
    let remaining = length

    while (remaining > 0) {
      const head = this.chunks[0]

      if (head.length <= remaining) {
        parts.push(head)
        this.chunks.shift()
        remaining -= head.length
      } else {
        parts.push(head.subarray(0, remaining))
        this.chunks[0] = head.subarray(remaining)
        remaining = 0
      }
    }

    this.buffered -= length

    return parts.length === 1 ? parts[0] : Buffer.concat(parts, length)
  }
}
