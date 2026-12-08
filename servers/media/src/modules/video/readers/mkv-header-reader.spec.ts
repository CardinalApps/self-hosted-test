import { describe, test, expect, beforeAll, afterAll } from '@jest/globals'
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'

import { ByteSource } from './byte-source'
import { readMkvHeader, MkvHeader } from './mkv-header-reader'

const fixtures = path.join(__dirname, '../../../../tests/fixtures/video')

// Encodes an EBML element size as a minimal-length variable-size integer.
function vint(value: number): Buffer {
  for (let length = 1; length <= 8; length++) {
    const max = Math.pow(2, 7 * length) - 1

    if (value < max) {
      const bytes = Buffer.alloc(length)
      let remaining = value

      for (let index = length - 1; index >= 0; index--) {
        bytes[index] = remaining % 256
        remaining = Math.floor(remaining / 256)
      }

      bytes[0] |= 0x80 >> (length - 1)

      return bytes
    }
  }

  throw new Error('Size too large for a vint')
}

function element(id: string, payload: Buffer): Buffer {
  return Buffer.concat([Buffer.from(id, 'hex'), vint(payload.length), payload])
}

// An element whose declared size is a lie, so a reader that trusts it would over-read.
function oversizedElement(id: string, declaredSize: number, payload: Buffer): Buffer {
  return Buffer.concat([Buffer.from(id, 'hex'), vint(declaredSize), payload])
}

function stringElement(id: string, value: string): Buffer {
  return element(id, Buffer.from(value, 'utf8'))
}

function uintElement(id: string, value: number): Buffer {
  const bytes = Buffer.alloc(8)
  bytes.writeBigUInt64BE(BigInt(value))
  return element(id, bytes)
}

function doubleElement(id: string, value: number): Buffer {
  const bytes = Buffer.alloc(8)
  bytes.writeDoubleBE(value)
  return element(id, bytes)
}

const EBML_HEADER = element('1a45dfa3', stringElement('4282', 'matroska'))

const INFO = element('1549a966', Buffer.concat([
  uintElement('2ad7b1', 1_000_000),
  doubleElement('4489', 2500),
  stringElement('7ba9', 'Synthetic'),
]))

const TAGS = element('1254c367', element('7373', Buffer.concat([
  element('63c0', Buffer.alloc(0)),
  element('67c8', Buffer.concat([stringElement('45a3', 'IMDB'), stringElement('4487', 'tt7654321')])),
])))

// A cluster big enough that reading any of it would be obvious in the byte count.
const CLUSTER = element('1f43b675', Buffer.alloc(4 * 1024 * 1024, 0x42))

let tempDir: string
let fileCount = 0

// Writes a synthetic container to disk so the byte counter reflects real reads.
async function readSynthetic(segmentBody: Buffer): Promise<MkvHeader> {
  const file = path.join(tempDir, `synthetic-${fileCount++}.mkv`)

  fs.writeFileSync(file, Buffer.concat([EBML_HEADER, element('18538067', segmentBody)]))

  const source = await ByteSource.open(file)

  try {
    return await readMkvHeader(source)
  } finally {
    await source.close()
  }
}

async function readFixture(name: string): Promise<MkvHeader> {
  const source = await ByteSource.open(path.join(fixtures, name))

  try {
    return await readMkvHeader(source)
  } finally {
    await source.close()
  }
}

beforeAll(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mkv-header-'))
})

afterAll(() => {
  fs.rmSync(tempDir, { recursive: true, force: true })
})

describe('readMkvHeader against the generated fixtures', () => {
  let header: MkvHeader

  beforeAll(async () => {
    header = await readFixture('tagged.mkv')
  })

  test('reads the doc type, title and duration', () => {
    expect(header.docType).toBe('matroska')
    expect(header.title).toBe('Fixture Movie')
    expect(header.durationSeconds).toBeCloseTo(1.5, 2)
  })

  test('reads every track with its kind, codec, language and flags', () => {
    expect(header.tracks).toHaveLength(3)

    const [video, audio, subtitle] = header.tracks

    expect(video.type).toBe('video')
    expect(video.codecId).toBe('V_MPEG4/ISO/AVC')
    expect(video.pixelWidth).toBe(128)
    expect(video.pixelHeight).toBe(96)
    expect(video.defaultDurationNanos).toBe(100_000_000)

    expect(audio.type).toBe('audio')
    expect(audio.codecId).toBe('A_AAC')
    expect(audio.language).toBe('eng')
    expect(audio.name).toBe('English Stereo')
    expect(audio.channels).toBe(1)
    expect(audio.sampleRate).toBe(44100)

    expect(subtitle.type).toBe('subtitle')
    expect(subtitle.codecId).toBe('S_TEXT/UTF8')
    expect(subtitle.language).toBe('eng')
    expect(subtitle.isForced).toBe(true)
  })

  test('reads file-level tags at their target level and drops per-track muxer noise', () => {
    const byName = Object.fromEntries(header.tags.map((tag) => [tag.name, tag]))

    expect(byName.IMDB).toEqual({ level: 'movie', name: 'IMDB', value: 'tt1234567' })
    expect(byName.GENRE.value).toBe('Testing')

    // ffmpeg writes a per-track DURATION tag; it must not land next to the file-level tags
    expect(header.tags.some((tag) => tag.name === 'DURATION')).toBe(false)
  })

  test('reads the attached cover byte for byte', () => {
    expect(header.attachments).toHaveLength(1)

    const [cover] = header.attachments

    expect(cover.name).toBe('cover.jpg')
    expect(cover.mime).toBe('image/jpeg')
    expect(cover.data.equals(fs.readFileSync(path.join(fixtures, 'cover.jpg')))).toBe(true)
  })

  test('reads a webm doc type through the same walk', async () => {
    const webm = await readFixture('tagged.webm')

    expect(webm.docType).toBe('webm')
    expect(webm.title).toBe('Fixture Webm')
    expect(webm.tracks.map((track) => track.codecId)).toEqual(['V_VP9', 'A_OPUS'])
  })
})

describe('readMkvHeader cluster handling', () => {
  test('stops at the first cluster and ignores what follows it', async () => {
    const header = await readSynthetic(Buffer.concat([INFO, CLUSTER, TAGS]))

    expect(header.title).toBe('Synthetic')
    expect(header.reachedCluster).toBe(true)
    expect(header.tags).toEqual([])
    expect(header.bytesRead).toBeLessThan(512 * 1024)
  })

  test('seeks straight to tags that a SeekHead places behind the cluster', async () => {
    const seekHeadFor = (position: number) => element('114d9b74', element('4dbb', Buffer.concat([
      element('53ab', Buffer.from('1254c367', 'hex')),
      uintElement('53ac', position),
    ])))

    // The SeekPosition is a fixed eight bytes, so the head's own length does not shift
    const headLength = seekHeadFor(0).length
    const tagsPosition = headLength + INFO.length + CLUSTER.length
    const body = Buffer.concat([seekHeadFor(tagsPosition), INFO, CLUSTER, TAGS])

    const header = await readSynthetic(body)

    expect(header.reachedCluster).toBe(true)
    expect(header.tags).toEqual([{ level: 'movie', name: 'IMDB', value: 'tt7654321' }])
    expect(header.bytesRead).toBeLessThan(512 * 1024)
  })
})

describe('readMkvHeader attachment limits', () => {
  test('sizes an attachment before reading it and skips one that is too large', async () => {
    const attachments = element('1941a469', oversizedElement('61a7', 64 * 1024 * 1024, Buffer.concat([
      stringElement('466e', 'huge.jpg'),
      stringElement('4660', 'image/jpeg'),
      oversizedElement('465c', 32 * 1024 * 1024, Buffer.alloc(0)),
    ])))

    const header = await readSynthetic(Buffer.concat([INFO, attachments]))

    expect(header.attachments).toEqual([])
    expect(header.bytesRead).toBeLessThan(512 * 1024)
  })

  test('skips attachments that are not images', async () => {
    const attachments = element('1941a469', element('61a7', Buffer.concat([
      stringElement('466e', 'font.ttf'),
      stringElement('4660', 'application/x-truetype-font'),
      element('465c', Buffer.alloc(64, 1)),
    ])))

    const header = await readSynthetic(Buffer.concat([INFO, attachments]))

    expect(header.attachments).toEqual([])
  })
})

describe('readMkvHeader chapters', () => {
  test('reads chapter timestamps and titles in order', async () => {
    const atom = (startNanos: number, endNanos: number, title: string) => element('b6', Buffer.concat([
      uintElement('91', startNanos),
      uintElement('92', endNanos),
      element('80', stringElement('85', title)),
    ]))

    const chapters = element('1043a770', element('45b9', Buffer.concat([
      atom(30_000_000_000, 60_000_000_000, 'Second'),
      atom(0, 30_000_000_000, 'First'),
    ])))

    const header = await readSynthetic(Buffer.concat([INFO, chapters]))

    expect(header.chapters).toEqual([
      { startMs: 0, endMs: 30_000, title: 'First' },
      { startMs: 30_000, endMs: 60_000, title: 'Second' },
    ])
  })
})

describe('readMkvHeader failure modes', () => {
  test('rejects a file that is not EBML', async () => {
    const file = path.join(tempDir, 'not-ebml.mkv')

    fs.writeFileSync(file, Buffer.from('this is not a container at all'))

    const source = await ByteSource.open(file)

    await expect(readMkvHeader(source)).rejects.toThrow()
    await source.close()
  })
})
