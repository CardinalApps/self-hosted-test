import { execFile } from 'child_process'

import { ByteSource } from '../../video/readers/byte-source'
import { resolveFfmpegBinary } from '../../../utils/ffmpeg'

export type KeyframeIndex = {
  // Presentation times of the primary video track's keyframes, in seconds, ascending
  times: number[],
  // Where each keyframe starts in the file, in bytes, when the index says
  positions?: number[],
  source: 'mkv-cues' | 'ffprobe',
  elapsedMs: number,
}

// EBML ids with their length marker kept
const ID = {
  ebml: 0x1a45dfa3,
  segment: 0x18538067,
  seekHead: 0x114d9b74,
  seek: 0x4dbb,
  seekId: 0x53ab,
  seekPosition: 0x53ac,
  info: 0x1549a966,
  timestampScale: 0x2ad7b1,
  tracks: 0x1654ae6b,
  trackEntry: 0xae,
  trackNumber: 0xd7,
  trackType: 0x83,
  cluster: 0x1f43b675,
  cues: 0x1c53bb6b,
  cuePoint: 0xbb,
  cueTime: 0xb3,
  cueTrackPositions: 0xb7,
  cueTrack: 0xf7,
  cueClusterPosition: 0xf1,
  cueRelativePosition: 0xf0,
}

const MATROSKA_VIDEO_TRACK = 1
const DEFAULT_TIMESTAMP_SCALE = 1_000_000
// A 3 h film with a keyframe every second carries well under 1 MB of cues
const MAX_CUES_BYTES = 32 * 1024 * 1024
const MAX_HEADER_ELEMENT_BYTES = 4 * 1024 * 1024

type Element = {
  id: number,
  dataStart: number,
  dataSize: number | null,
}

function vintLength(first: number): number {
  for (let length = 1; length <= 8; length++) {
    if (first & (0x80 >> (length - 1))) {
      return length
    }
  }

  return 0
}

// Parses an element header at `offset` in `buffer`.
export function parseElementHeader(buffer: Buffer, offset: number): Element | null {
  if (offset >= buffer.length) {
    return null
  }

  const idLength = vintLength(buffer[offset])

  if (!idLength || idLength > 4 || offset + idLength >= buffer.length) {
    return null
  }

  let id = 0
  for (let i = 0; i < idLength; i++) {
    id = id * 256 + buffer[offset + i]
  }

  const sizeOffset = offset + idLength
  const sizeLength = vintLength(buffer[sizeOffset])

  if (!sizeLength || sizeOffset + sizeLength > buffer.length) {
    return null
  }

  const mask = 0xff >> sizeLength
  let size = buffer[sizeOffset] & mask
  let unknown = size === mask

  for (let i = 1; i < sizeLength; i++) {
    const byte = buffer[sizeOffset + i]
    size = size * 256 + byte
    unknown = unknown && byte === 0xff
  }

  return { id, dataStart: sizeOffset + sizeLength, dataSize: unknown ? null : size }
}

// The children of an element whose content is already in memory.
function* children(buffer: Buffer, start: number, end: number): Generator<{ id: number, start: number, end: number }> {
  let position = start

  while (position < end) {
    const header = parseElementHeader(buffer, position)

    if (!header) {
      return
    }

    const childEnd = header.dataSize === null ? end : Math.min(header.dataStart + header.dataSize, end)

    yield { id: header.id, start: header.dataStart, end: childEnd }
    position = childEnd
  }
}

function readUint(buffer: Buffer, start: number, end: number): number {
  let value = 0
  for (let i = start; i < end; i++) {
    value = value * 256 + buffer[i]
  }
  return value
}

function firstChildUint(buffer: Buffer, start: number, end: number, id: number): number | undefined {
  for (const child of children(buffer, start, end)) {
    if (child.id === id) {
      return readUint(buffer, child.start, child.end)
    }
  }
  return undefined
}

async function readElementAt(source: ByteSource, position: number): Promise<Element | null> {
  const head = await source.slice(position, 12)
  const header = parseElementHeader(head, 0)

  if (!header) {
    return null
  }

  return { ...header, dataStart: position + header.dataStart }
}

export type Keyframes = { times: number[], positions: number[] }

/**
 * Reads the keyframe times of the first video track from a Matroska file's Cues, with where each
 * one sits in the file. mkvmerge and FFmpeg both write a cue point for every video keyframe, so
 * this is the full list, read from a few hundred KB of the file. Returns null when the file has
 * no usable Cues.
 */
export async function readMatroskaKeyframes(source: ByteSource): Promise<Keyframes | null> {
  const ebml = await readElementAt(source, 0)

  if (!ebml || ebml.id !== ID.ebml || ebml.dataSize === null) {
    return null
  }

  const segment = await readElementAt(source, ebml.dataStart + ebml.dataSize)

  if (!segment || segment.id !== ID.segment) {
    return null
  }

  const segmentEnd = segment.dataSize === null ? source.size : segment.dataStart + segment.dataSize
  let timestampScale = DEFAULT_TIMESTAMP_SCALE
  let videoTrack: number | undefined
  let cuesPosition: number | undefined
  let position = segment.dataStart

  while (position < segmentEnd) {
    const element = await readElementAt(source, position)

    if (!element || element.id === ID.cluster || element.dataSize === null) {
      break
    }

    if (element.id === ID.cues) {
      cuesPosition = position
    } else if ([ID.seekHead, ID.info, ID.tracks].includes(element.id) && element.dataSize <= MAX_HEADER_ELEMENT_BYTES) {
      const content = await source.slice(element.dataStart, element.dataSize)

      if (element.id === ID.info) {
        timestampScale = firstChildUint(content, 0, content.length, ID.timestampScale) ?? DEFAULT_TIMESTAMP_SCALE
      }

      if (element.id === ID.tracks) {
        for (const entry of children(content, 0, content.length)) {
          if (entry.id === ID.trackEntry && firstChildUint(content, entry.start, entry.end, ID.trackType) === MATROSKA_VIDEO_TRACK) {
            videoTrack = firstChildUint(content, entry.start, entry.end, ID.trackNumber)
            break
          }
        }
      }

      if (element.id === ID.seekHead) {
        for (const seek of children(content, 0, content.length)) {
          if (seek.id !== ID.seek) {
            continue
          }

          const target = firstChildUint(content, seek.start, seek.end, ID.seekId)
          const offset = firstChildUint(content, seek.start, seek.end, ID.seekPosition)

          if (target === ID.cues && offset !== undefined) {
            cuesPosition = segment.dataStart + offset
          }
        }
      }
    }

    position = element.dataStart + element.dataSize
  }

  if (cuesPosition === undefined || videoTrack === undefined) {
    return null
  }

  const cues = await readElementAt(source, cuesPosition)

  if (!cues || cues.id !== ID.cues || cues.dataSize === null || cues.dataSize > MAX_CUES_BYTES) {
    return null
  }

  const content = await source.slice(cues.dataStart, cues.dataSize)
  // Time to byte position; the position is the keyframe's Cluster, plus its place inside it when given
  const keyframes = new Map<number, number>()

  for (const point of children(content, 0, content.length)) {
    if (point.id !== ID.cuePoint) {
      continue
    }

    let time: number | undefined
    let position: number | undefined

    for (const field of children(content, point.start, point.end)) {
      if (field.id === ID.cueTime) {
        time = readUint(content, field.start, field.end)
      } else if (field.id === ID.cueTrackPositions && firstChildUint(content, field.start, field.end, ID.cueTrack) === videoTrack) {
        const cluster = firstChildUint(content, field.start, field.end, ID.cueClusterPosition) ?? 0
        position = segment.dataStart + cluster + (firstChildUint(content, field.start, field.end, ID.cueRelativePosition) ?? 0)
      }
    }

    if (position !== undefined && time !== undefined) {
      keyframes.set(time * timestampScale / 1e9, position)
    }
  }

  if (!keyframes.size) {
    return null
  }

  const times = [...keyframes.keys()].sort((a, b) => a - b)

  return { times, positions: times.map((time) => keyframes.get(time) as number) }
}

/**
 * The slow path: every video packet's flags, which means demuxing the whole file. A 40 GB remux
 * takes tens of seconds, so this is only for files without an index we can read directly.
 */
export function probeKeyframes(absolutePath: string): Promise<Keyframes> {
  return new Promise((resolve, reject) => {
    execFile(
      resolveFfmpegBinary('ffprobe'),
      ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'packet=pts_time,pos,flags', '-of', 'csv=p=0', absolutePath],
      { maxBuffer: 256 * 1024 * 1024 },
      (error, stdout) => {
        if (error) {
          return reject(error)
        }

        const keyframes = String(stdout)
          .split('\n')
          .filter((line) => line.includes(',K'))
          .map((line) => line.split(',').map(Number))
          .filter(([time]) => Number.isFinite(time))
          .sort((a, b) => a[0] - b[0])

        resolve({ times: keyframes.map(([time]) => time), positions: keyframes.map(([, position]) => position) })
      },
    )
  })
}

export async function readKeyframes(absolutePath: string): Promise<KeyframeIndex> {
  const startedAt = Date.now()

  if (/\.(mkv|webm)$/i.test(absolutePath)) {
    const source = await ByteSource.open(absolutePath)

    try {
      const keyframes = await readMatroskaKeyframes(source)

      if (keyframes) {
        return { ...keyframes, source: 'mkv-cues', elapsedMs: Date.now() - startedAt }
      }
    } finally {
      await source.close()
    }
  }

  const keyframes = await probeKeyframes(absolutePath)
  const positions = keyframes.positions.every((position) => Number.isFinite(position) && position >= 0) ? keyframes.positions : undefined

  return { times: keyframes.times, positions, source: 'ffprobe', elapsedMs: Date.now() - startedAt }
}
