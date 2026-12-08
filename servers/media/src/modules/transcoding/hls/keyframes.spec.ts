import { describe, test, expect } from '@jest/globals'

import { ByteSource } from '../../video/readers/byte-source'
import { readMatroskaKeyframes } from './keyframes'

// An element with an 8-byte size, which every EBML reader must accept
const element = (id: number, ...children: Buffer[]): Buffer => {
  const hex = id.toString(16)
  const idBytes = Buffer.from(hex.length % 2 ? `0${hex}` : hex, 'hex')
  const body = Buffer.concat(children)
  const size = Buffer.alloc(8)
  size.writeUInt8(0x01, 0)
  size.writeUIntBE(body.length, 2, 6)
  return Buffer.concat([idBytes, size, body])
}

const uint = (id: number, value: number, width = 4): Buffer => {
  const bytes = Buffer.alloc(width)
  bytes.writeUIntBE(value, 0, width)
  return element(id, bytes)
}

const cuePoint = (time: number, track: number, cluster = 0, relative?: number) => element(
  0xbb,
  uint(0xb3, time),
  element(0xb7, uint(0xf7, track, 1), uint(0xf1, cluster), ...(relative === undefined ? [] : [uint(0xf0, relative)])),
)

function matroska({ cuesFirst = false, scale = 1_000_000 } = {}): Buffer {
  const info = element(0x1549a966, uint(0x2ad7b1, scale))
  const tracks = element(
    0x1654ae6b,
    element(0xae, uint(0xd7, 2, 1), uint(0x83, 2, 1)),
    element(0xae, uint(0xd7, 1, 1), uint(0x83, 1, 1)),
  )
  const cluster = element(0x1f43b675, Buffer.alloc(64))
  const cues = element(0x1c53bb6b, cuePoint(0, 1, 100), cuePoint(2002, 1, 100, 5000), cuePoint(3000, 2, 900), cuePoint(4004, 1, 90_000))
  const seekHead = (cuesOffset: number) => element(0x114d9b74, element(0x4dbb, element(0x53ab, Buffer.from('1c53bb6b', 'hex')), uint(0x53ac, cuesOffset)))

  const before = cuesFirst ? [info, tracks, cues, cluster] : [info, tracks, cluster]
  const cuesOffset = seekHead(0).length + info.length + tracks.length + (cuesFirst ? 0 : cluster.length)
  const segment = element(0x18538067, seekHead(cuesOffset), ...before, ...(cuesFirst ? [] : [cues]))

  return Buffer.concat([element(0x1a45dfa3, element(0x4282, Buffer.from('matroska'))), segment])
}

describe('readMatroskaKeyframes', () => {
  test('reads the video track\'s cue times through the SeekHead, skipping other tracks\' cues', async () => {
    expect((await readMatroskaKeyframes(ByteSource.fromBuffer(matroska())))?.times).toEqual([0, 2.002, 4.004])
  })

  test('places each keyframe in the file: its Cluster, from the Segment\'s data, and its place in the Cluster', async () => {
    const file = matroska()
    const keyframes = await readMatroskaKeyframes(ByteSource.fromBuffer(file))
    // The EBML header, then the Segment's id and 8-byte size
    const segmentData = file.indexOf(Buffer.from('18538067', 'hex')) + 4 + 8

    expect(keyframes?.positions).toEqual([segmentData + 100, segmentData + 100 + 5000, segmentData + 90_000])
  })

  test('finds Cues placed before the first Cluster', async () => {
    expect((await readMatroskaKeyframes(ByteSource.fromBuffer(matroska({ cuesFirst: true }))))?.times).toEqual([0, 2.002, 4.004])
  })

  test('applies the timestamp scale', async () => {
    const { times } = await readMatroskaKeyframes(ByteSource.fromBuffer(matroska({ scale: 100_000 })))

    expect(times.map((time) => time.toFixed(4))).toEqual(['0.0000', '0.2002', '0.4004'])
  })

  test('answers null for something that is not Matroska', async () => {
    expect(await readMatroskaKeyframes(ByteSource.fromBuffer(Buffer.from('not a matroska file at all')))).toBeNull()
  })
})
