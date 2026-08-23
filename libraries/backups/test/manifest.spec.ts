import { zstdCompressSync } from 'node:zlib'

import {
  test,
  expect,
  describe,
} from '@jest/globals'

import {
  ManifestFormatError,
  ManifestTruncatedError,
  openManifest,
  writeManifest,
} from '../src'
import type { ManifestEntry, ManifestHeader } from '../src'

const HEADER: ManifestHeader = {
  v: 1,
  backupId: 'bk_123',
  createdAt: '2026-08-23T17:04:05.678Z',
}

const ENTRIES: ManifestEntry[] = [
  {
    path: 'Radiohead/Kid A/01 Everything In Its Right Place.flac',
    section: 'music',
    libraryId: 'lib_1',
    libraryName: 'Main Music',
    size: 41_235_982,
    mtime: 1_756_000_000_000,
    sha256: '64aeebdba8e6193f956add8e26ef6169f0d5019da8bff126ac60e54d28095b17',
    contentId: '64aeebdba8e6193f956add8e26ef6169f0d5019da8bff126ac60e54d28095b17',
  },
  {
    // Photos have no libraries yet, so their entries carry null library info.
    path: '2019/summer/IMG_0042.HEIC',
    section: 'photos',
    libraryId: null,
    libraryName: null,
    size: 2_884_112,
    mtime: 1_560_000_000_000,
    sha256: '7edbf4171d8ba363ce6f4f99765125e2abb97351e7b433f573802f7cd0258fea',
    contentId: '6fb82e4ceedc1fc6c36c3c2598083d11bdf5a31aecb22fc2a9ee3adba8adcae7',
  },
  {
    path: 'Various Artists/Ünïcøde — “quotes”, commas/03 track.mp3',
    section: 'music',
    libraryId: 'lib_2',
    libraryName: 'Ünïcøde Library',
    size: 0,
    mtime: 0,
    sha256: 'a'.repeat(64),
    contentId: 'b'.repeat(64),
  },
]

async function collect<T>(source: AsyncIterable<T>): Promise<T[]> {
  const out: T[] = []
  for await (const item of source) out.push(item)
  return out
}

async function concatBytes(source: AsyncIterable<Uint8Array>): Promise<Uint8Array> {
  const chunks = await collect(source)
  const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0)
  const out = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    out.set(chunk, offset)
    offset += chunk.length
  }
  return out
}

// Builds a manifest blob from raw lines, bypassing the writer, so malformed input can be tested.
function compressLines(lines: string[], terminated = true): Uint8Array {
  const text = lines.join('\n') + (terminated ? '\n' : '')
  return new Uint8Array(zstdCompressSync(Buffer.from(text, 'utf8')))
}

describe('writeManifest / openManifest round trip', () => {
  test('preserves the header and every entry, in order', async () => {
    const bytes = await concatBytes(writeManifest(HEADER, ENTRIES))
    const manifest = await openManifest([bytes])

    expect(manifest.header).toEqual(HEADER)
    await expect(collect(manifest.entries)).resolves.toEqual(ENTRIES)
  })

  test('reads back identically no matter how the byte stream is chunked', async () => {
    const bytes = await concatBytes(writeManifest(HEADER, ENTRIES))
    const oneByteAtATime = (function *() {
      for (let i = 0; i < bytes.length; i++) yield bytes.subarray(i, i + 1)
    })()

    const manifest = await openManifest(oneByteAtATime)
    expect(manifest.header).toEqual(HEADER)
    await expect(collect(manifest.entries)).resolves.toEqual(ENTRIES)
  })

  test('accepts an async iterable of entries', async () => {
    async function *source() {
      for (const entry of ENTRIES) yield entry
    }

    const manifest = await openManifest(writeManifest(HEADER, source()))
    await expect(collect(manifest.entries)).resolves.toEqual(ENTRIES)
  })

  test('handles an empty snapshot', async () => {
    const manifest = await openManifest(writeManifest(HEADER, []))
    expect(manifest.header).toEqual(HEADER)
    await expect(collect(manifest.entries)).resolves.toEqual([])
  })

  test('compresses — the blob is far smaller than the raw JSON lines', async () => {
    const many = Array.from({ length: 2000 }, (_unused, i) => ({ ...ENTRIES[0], path: `music/${i}.flac` }))
    const bytes = await concatBytes(writeManifest(HEADER, many))
    const rawSize = many.reduce((sum, entry) => sum + JSON.stringify(entry).length + 1, 0)
    expect(bytes.length).toBeLessThan(rawSize / 4)
  })
})

describe('streaming behaviour', () => {
  const TOTAL = 100_000

  test('round-trips 100k entries without either side holding the full set', async () => {
    let produced = 0
    let consumed = 0
    let maxInFlight = 0
    let producedWhenFirstRead = -1

    function *source(): Generator<ManifestEntry> {
      for (let i = 0; i < TOTAL; i++) {
        produced++
        maxInFlight = Math.max(maxInFlight, produced - consumed)
        yield { ...ENTRIES[i % ENTRIES.length], path: `section/${i}/file-${i}.bin`, size: i, mtime: i }
      }
    }

    const manifest = await openManifest(writeManifest(HEADER, source()))
    let last: ManifestEntry | undefined

    for await (const entry of manifest.entries) {
      if (consumed === 0) producedWhenFirstRead = produced
      consumed++
      maxInFlight = Math.max(maxInFlight, produced - consumed)
      last = entry
    }

    expect(consumed).toBe(TOTAL)
    expect(last).toEqual({
      ...ENTRIES[(TOTAL - 1) % ENTRIES.length],
      path: `section/${TOTAL - 1}/file-${TOTAL - 1}.bin`,
      size: TOTAL - 1,
      mtime: TOTAL - 1,
    })
    // The writer must not have drained the whole source before the reader saw its first entry.
    expect(producedWhenFirstRead).toBeGreaterThan(0)
    expect(producedWhenFirstRead).toBeLessThan(TOTAL)
    expect(maxInFlight).toBeLessThan(TOTAL / 2)
  }, 120_000)

  test('the reader stops pulling when the consumer breaks out early', async () => {
    let produced = 0

    function *source(): Generator<ManifestEntry> {
      for (let i = 0; i < TOTAL; i++) {
        produced++
        yield { ...ENTRIES[0], path: `section/${i}.bin` }
      }
    }

    const manifest = await openManifest(writeManifest(HEADER, source()))
    const seen: ManifestEntry[] = []

    for await (const entry of manifest.entries) {
      seen.push(entry)
      if (seen.length === 5) break
    }

    expect(seen).toHaveLength(5)
    expect(produced).toBeLessThan(TOTAL)
  }, 120_000)
})

describe('reader rejections', () => {
  test('garbage bytes throw ManifestFormatError', async () => {
    const garbage = new TextEncoder().encode('this is definitely not a zstd frame, just ascii')
    await expect(openManifest([garbage])).rejects.toBeInstanceOf(ManifestFormatError)
  })

  test('an empty stream throws ManifestTruncatedError', async () => {
    await expect(openManifest([])).rejects.toBeInstanceOf(ManifestTruncatedError)
  })

  test('a manifest truncated mid-stream throws ManifestTruncatedError', async () => {
    const many = Array.from({ length: 5000 }, (_unused, i) => ({ ...ENTRIES[0], path: `music/${i}.flac` }))
    const bytes = await concatBytes(writeManifest(HEADER, many))
    const cut = bytes.subarray(0, bytes.length - 32)

    const manifest = await openManifest([cut])
    await expect(collect(manifest.entries)).rejects.toBeInstanceOf(ManifestTruncatedError)
  })

  test('a final line with no terminator throws ManifestTruncatedError', async () => {
    const bytes = compressLines([JSON.stringify(HEADER), JSON.stringify(ENTRIES[0])], false)
    const manifest = await openManifest([bytes])
    await expect(collect(manifest.entries)).rejects.toBeInstanceOf(ManifestTruncatedError)
  })

  test('a header-only stream with no terminator throws ManifestTruncatedError', async () => {
    const bytes = compressLines([JSON.stringify(HEADER)], false)
    await expect(openManifest([bytes])).rejects.toBeInstanceOf(ManifestTruncatedError)
  })

  test('a non-JSON header throws ManifestFormatError', async () => {
    const bytes = compressLines(['not json', JSON.stringify(ENTRIES[0])])
    await expect(openManifest([bytes])).rejects.toBeInstanceOf(ManifestFormatError)
  })

  test('an unsupported format version throws ManifestFormatError', async () => {
    const bytes = compressLines([JSON.stringify({ ...HEADER, v: 99 }), JSON.stringify(ENTRIES[0])])
    await expect(openManifest([bytes])).rejects.toBeInstanceOf(ManifestFormatError)
  })

  test('a header missing backupId throws ManifestFormatError', async () => {
    const bytes = compressLines([JSON.stringify({ v: 1, createdAt: HEADER.createdAt }), JSON.stringify(ENTRIES[0])])
    await expect(openManifest([bytes])).rejects.toBeInstanceOf(ManifestFormatError)
  })

  test('a non-JSON entry line throws ManifestFormatError', async () => {
    const bytes = compressLines([JSON.stringify(HEADER), '{ not json'])
    const manifest = await openManifest([bytes])
    await expect(collect(manifest.entries)).rejects.toBeInstanceOf(ManifestFormatError)
  })

  test.each([
    'path',
    'section',
    'libraryId',
    'libraryName',
    'size',
    'mtime',
    'sha256',
    'contentId',
  ])('an entry missing %s throws ManifestFormatError', async (field) => {
    const broken: Record<string, unknown> = { ...ENTRIES[0] }
    delete broken[field]
    const bytes = compressLines([JSON.stringify(HEADER), JSON.stringify(broken)])

    const manifest = await openManifest([bytes])
    await expect(collect(manifest.entries)).rejects.toBeInstanceOf(ManifestFormatError)
  })

  test('an entry with a wrongly typed field throws ManifestFormatError', async () => {
    const bytes = compressLines([JSON.stringify(HEADER), JSON.stringify({ ...ENTRIES[0], size: '41' })])
    const manifest = await openManifest([bytes])
    await expect(collect(manifest.entries)).rejects.toBeInstanceOf(ManifestFormatError)
  })

  test('an entry with an unknown section throws ManifestFormatError', async () => {
    const bytes = compressLines([JSON.stringify(HEADER), JSON.stringify({ ...ENTRIES[0], section: 'cinema' })])
    const manifest = await openManifest([bytes])
    await expect(collect(manifest.entries)).rejects.toBeInstanceOf(ManifestFormatError)
  })
})
