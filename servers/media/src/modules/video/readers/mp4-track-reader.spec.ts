import { describe, test, expect, beforeAll } from '@jest/globals'
import * as path from 'path'

import { ByteSource } from './byte-source'
import { readMp4Header, Mp4Header } from './mp4-track-reader'

const fixtures = path.join(__dirname, '../../../../tests/fixtures/video')

async function readFixture(name: string): Promise<Mp4Header> {
  const source = await ByteSource.open(path.join(fixtures, name))

  try {
    return await readMp4Header(source)
  } finally {
    await source.close()
  }
}

function box(type: string, payload: Buffer): Buffer {
  const head = Buffer.alloc(8)

  head.writeUInt32BE(payload.length + 8)
  head.write(type, 4, 'latin1')

  return Buffer.concat([head, payload])
}

// The same box written with the 64-bit largesize escape that big files use.
function largeBox(type: string, payload: Buffer): Buffer {
  const head = Buffer.alloc(16)

  head.writeUInt32BE(1)
  head.write(type, 4, 'latin1')
  head.writeBigUInt64BE(BigInt(payload.length + 16), 8)

  return Buffer.concat([head, payload])
}

function movieHeader(timescale: number, duration: number): Buffer {
  const payload = Buffer.alloc(100)

  payload.writeUInt32BE(0, 0)
  payload.writeUInt32BE(0, 4)
  payload.writeUInt32BE(0, 8)
  payload.writeUInt32BE(timescale, 12)
  payload.writeUInt32BE(duration, 16)

  return box('mvhd', payload)
}

// An Apple keyed metadata block: a keys table plus an ilst indexed into it.
function keyedMetadata(entries: [string, string][]): Buffer {
  const keysPayload = Buffer.concat([
    Buffer.alloc(4),
    (() => {
      const count = Buffer.alloc(4)
      count.writeUInt32BE(entries.length)
      return count
    })(),
    ...entries.map(([key]) => box('mdta', Buffer.from(key, 'utf8'))),
  ])

  const items = entries.map(([, value], index) => {
    const dataPayload = Buffer.concat([
      Buffer.from([0, 0, 0, 1, 0, 0, 0, 0]),
      Buffer.from(value, 'utf8'),
    ])
    const data = box('data', dataPayload)
    const head = Buffer.alloc(8)

    head.writeUInt32BE(data.length + 8)
    head.writeUInt32BE(index + 1, 4)

    return Buffer.concat([head, data])
  })

  return box('meta', Buffer.concat([box('keys', keysPayload), box('ilst', Buffer.concat(items))]))
}

describe('readMp4Header against the generated fixtures', () => {
  let header: Mp4Header

  beforeAll(async () => {
    header = await readFixture('itunes.mp4')
  })

  test('reads the major brand and the movie duration', () => {
    expect(header.majorBrand).toBe('isom')
    expect(header.durationSeconds).toBeCloseTo(1, 1)
  })

  test('reads both tracks with their kind, size and codec', () => {
    expect(header.tracks).toHaveLength(2)

    const [video, audio] = header.tracks

    expect(video.kind).toBe('video')
    expect(video.handler).toBe('vide')
    expect(video.codec).toBe('h264')
    expect(video.width).toBe(128)
    expect(video.height).toBe(96)

    expect(audio.kind).toBe('audio')
    expect(audio.handler).toBe('soun')
    expect(audio.codec).toBe('aac')
    expect(audio.channels).toBe(1)
    expect(audio.sampleRate).toBe(44100)
  })

  test('builds codec strings the browser gate can pass to canPlayType', () => {
    const [video, audio] = header.tracks

    expect(video.codecString).toMatch(/^avc1\.[0-9a-f]{6}$/)
    expect(audio.codecString).toBe('mp4a.40.2')
  })

  test('reports an undefined language rather than the und placeholder', () => {
    expect(header.tracks.every((track) => track.language === undefined)).toBe(true)
  })

  test('finds a duration in a video-only file, which music-metadata cannot', async () => {
    const videoOnly = await readFixture('video-only.mp4')

    expect(videoOnly.tracks).toHaveLength(1)
    expect(videoOnly.tracks[0].kind).toBe('video')
    expect(videoOnly.durationSeconds).toBeCloseTo(1, 1)
    expect(videoOnly.tracks[0].durationSeconds).toBeCloseTo(1, 1)
  })

  test('reads a moov that trails mdat by stepping over mdat', async () => {
    const trailing = await readFixture('trailing-moov.mp4')

    expect(trailing.durationSeconds).toBeCloseTo(1, 1)
    expect(trailing.tracks.map((track) => track.kind)).toEqual(['video', 'audio'])
    expect(trailing.bytesRead).toBeLessThan(64 * 1024)
  })

  test('reads the quicktime brand and a rotation from the track matrix', async () => {
    const rotated = await readFixture('rotated.mov')

    expect(rotated.majorBrand).toBe('qt  ')
    expect(rotated.tracks[0].rotation).toBe(90)
    expect(rotated.tracks[0].width).toBe(128)
    expect(rotated.tracks[0].height).toBe(96)
  })

  test('reports an unrotated track as zero degrees', () => {
    expect(header.tracks[0].rotation).toBe(0)
  })
})

describe('readMp4Header chapters', () => {
  test('reads the Nero chpl box that ffmpeg and HandBrake write', async () => {
    const header = await readFixture('chapters.mp4')

    expect(header.chapters).toEqual([
      { startMs: 0, title: 'Opening' },
      { startMs: 400, title: 'Finale' },
    ])
  })

  test('leaves the chapter text track out of the track list', async () => {
    const header = await readFixture('chapters.mp4')

    expect(header.tracks.map((track) => track.kind)).toEqual(['video', 'audio'])
  })

  test('falls back to the tref/chap text track when there is no chpl', async () => {
    const source = await ByteSource.open(path.join(fixtures, 'chapters.mp4'))

    try {
      // Rename the chpl box in place so only the chapter track is left to read
      const full = await source.slice(0, source.size)
      const damaged = Buffer.from(full)

      damaged.write('chpx', damaged.indexOf(Buffer.from('chpl')), 'latin1')

      const header = await readMp4Header(ByteSource.fromBuffer(damaged))

      expect(header.chapters.map((chapter) => chapter.title)).toEqual(['Opening', 'Finale'])
      expect(header.chapters.map((chapter) => chapter.startMs)).toEqual([0, 400])
      expect(header.chapters[0].endMs).toBe(400)
    } finally {
      await source.close()
    }
  })

  test('reports no chapters for a file that has none', async () => {
    expect((await readFixture('itunes.mp4')).chapters).toEqual([])
  })
})

describe('readMp4Header on synthetic boxes', () => {
  test('follows a 64-bit largesize box', async () => {
    const file = Buffer.concat([
      box('ftyp', Buffer.from('isom\x00\x00\x02\x00isomiso2', 'latin1')),
      largeBox('moov', movieHeader(1000, 4500)),
    ])

    const header = await readMp4Header(ByteSource.fromBuffer(file))

    expect(header.majorBrand).toBe('isom')
    expect(header.durationSeconds).toBe(4.5)
  })

  test('reads Apple keyed metadata under moov/meta', async () => {
    const file = Buffer.concat([
      box('ftyp', Buffer.from('qt  \x00\x00\x02\x00qt  ', 'latin1')),
      box('moov', Buffer.concat([
        movieHeader(600, 1200),
        keyedMetadata([
          ['com.apple.quicktime.creationdate', '2023-07-04T11:22:33-0400'],
          ['com.apple.quicktime.model', 'iPhone 14 Pro'],
        ]),
      ])),
    ])

    const header = await readMp4Header(ByteSource.fromBuffer(file))

    expect(header.keyedMetadata).toEqual({
      'com.apple.quicktime.creationdate': '2023-07-04T11:22:33-0400',
      'com.apple.quicktime.model': 'iPhone 14 Pro',
    })
  })

  test('rejects a file with no moov', async () => {
    const file = box('ftyp', Buffer.from('isom\x00\x00\x02\x00isom', 'latin1'))

    await expect(readMp4Header(ByteSource.fromBuffer(file))).rejects.toThrow()
  })
})
