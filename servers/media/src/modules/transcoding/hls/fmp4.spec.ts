import { describe, test, expect } from '@jest/globals'

import { Fmp4Fragment, Fmp4Splitter, readFragmentStart } from './fmp4'

const box = (type: string, ...children: Buffer[]): Buffer => {
  const body = Buffer.concat(children)
  const header = Buffer.alloc(8)
  header.writeUInt32BE(8 + body.length, 0)
  header.write(type, 4, 'latin1')
  return Buffer.concat([header, body])
}

const fullBox = (type: string, version: number, flags: number, body: Buffer): Buffer => {
  const head = Buffer.alloc(4)
  head.writeUInt8(version, 0)
  head.writeUIntBE(flags, 1, 3)
  return box(type, head, body)
}

const mdhd = (timescale: number): Buffer => {
  const body = Buffer.alloc(20)
  body.writeUInt32BE(timescale, 8)
  return fullBox('mdhd', 0, 0, body)
}

const moov = (timescale: number) => box('moov', box('trak', box('mdia', mdhd(timescale))))

const tfdt = (decodeTime: number): Buffer => {
  const body = Buffer.alloc(8)
  body.writeBigUInt64BE(BigInt(decodeTime))
  return fullBox('tfdt', 1, 0, body)
}

// One sample with a duration, a size and a composition offset
const trun = (compositionOffset: number): Buffer => {
  const body = Buffer.alloc(16)
  body.writeUInt32BE(1, 0)
  body.writeUInt32BE(1001, 4)
  body.writeUInt32BE(4, 8)
  body.writeInt32BE(compositionOffset, 12)
  return fullBox('trun', 1, 0x100 | 0x200 | 0x800, body)
}

const moof = (decodeTime: number, compositionOffset = 0) => box('moof', box('traf', tfdt(decodeTime), trun(compositionOffset)))
const mdat = (bytes: number) => box('mdat', Buffer.alloc(bytes, 7))

describe('readFragmentStart', () => {
  test('adds the first sample\'s composition offset to the decode time', () => {
    expect(readFragmentStart(moof(90_000 * 10, 6006), 90_000)).toBeCloseTo(10.0667, 4)
  })

  test('reads the decode time alone when there is no offset', () => {
    expect(readFragmentStart(moof(48_000 * 3), 48_000)).toBe(3)
  })
})

describe('Fmp4Splitter', () => {
  test('hands over the init section, then each moof + mdat with its start time, however the bytes arrive', () => {
    const stream = Buffer.concat([
      box('ftyp', Buffer.from('isom')),
      moov(1000),
      moof(10_000, 80),
      mdat(5000),
      moof(16_000, 80),
      mdat(3000),
      box('mfra'),
    ])

    for (const chunkSize of [1, 7, 4096, stream.length]) {
      const inits: Buffer[] = []
      const fragments: Fmp4Fragment[] = []
      const splitter = new Fmp4Splitter({ onInit: (init) => inits.push(init), onFragment: (fragment) => fragments.push(fragment) })

      for (let offset = 0; offset < stream.length; offset += chunkSize) {
        splitter.push(stream.subarray(offset, offset + chunkSize))
      }

      expect(inits).toHaveLength(1)
      expect(inits[0].toString('latin1', 4, 8)).toBe('ftyp')
      expect(fragments.map((fragment) => fragment.startSeconds)).toEqual([10.08, 16.08])
      expect(fragments[0].data.toString('latin1', 4, 8)).toBe('moof')
      expect(fragments[0].data.length).toBe(moof(10_000, 80).length + mdat(5000).length)
    }
  })
})
