import { ByteSource } from './byte-source'

export type Mp4TrackKind = 'video' | 'audio' | 'subtitle' | 'other'

export type Mp4Track = {
  id: number,
  kind: Mp4TrackKind,
  handler: string,
  codec?: string,
  codecString?: string,
  language?: string,
  name?: string,
  width?: number,
  height?: number,
  rotation?: number,
  channels?: number,
  sampleRate?: number,
  durationSeconds?: number,
  timescale?: number,
  isEnabled: boolean,
}

export type Mp4Chapter = {
  startMs: number,
  endMs?: number,
  title?: string,
}

export type Mp4Header = {
  majorBrand: string,
  compatibleBrands: string[],
  durationSeconds?: number,
  creationTime?: Date,
  tracks: Mp4Track[],
  chapters: Mp4Chapter[],
  // moov/meta keyed metadata, e.g. com.apple.quicktime.creationdate
  keyedMetadata: Record<string, string | number>,
  bytesRead: number,
}

type BoxHeader = {
  type: string,
  start: number,
  contentStart: number,
  end: number,
}

const MAX_BOX_DEPTH = 12
const MAX_KEYS = 256
const MAX_STRING_BYTES = 4 * 1024
const MAX_SAMPLE_ENTRY_BYTES = 64 * 1024
const MAX_CHAPTERS = 1024
const MAX_CHAPTER_BYTES = 64 * 1024
const MAX_CHAPTER_TITLE_BYTES = 1024
// Nero chpl counts in units of 100 nanoseconds
const NERO_UNITS_PER_MS = 10_000
// 1904-01-01 UTC, the epoch every ISO BMFF timestamp counts from
const MOVIE_EPOCH_MS = Date.UTC(1904, 0, 1)

const CODECS: Record<string, string> = {
  avc1: 'h264',
  avc3: 'h264',
  hvc1: 'hevc',
  hev1: 'hevc',
  av01: 'av1',
  vp09: 'vp9',
  vp08: 'vp8',
  mp4v: 'mpeg4',
  mp4a: 'aac',
  'ac-3': 'ac3',
  'ec-3': 'eac3',
  Opus: 'opus',
  fLaC: 'flac',
  alac: 'alac',
  tx3g: 'tx3g',
  wvtt: 'webvtt',
  stpp: 'ttml',
  c608: 'eia608',
  c708: 'eia708',
}

const HANDLER_KINDS: Record<string, Mp4TrackKind> = {
  vide: 'video',
  soun: 'audio',
  sbtl: 'subtitle',
  subt: 'subtitle',
  text: 'subtitle',
  clcp: 'subtitle',
}

/**
 * Walks the box tree of an ISO BMFF or QuickTime file. It is the authority for
 * duration, dimensions, rotation and track kinds; `music-metadata` derives an
 * MP4 duration from the first audio track only, so a video-only file gets none
 * from it, and it never reads tkhd.
 */
export async function readMp4Header(source: ByteSource): Promise<Mp4Header> {
  const header: Mp4Header = {
    majorBrand: '',
    compatibleBrands: [],
    tracks: [],
    chapters: [],
    keyedMetadata: {},
    bytesRead: 0,
  }

  let moov: BoxHeader | null = null

  for await (const box of boxes(source, 0, source.size)) {
    if (box.type === 'ftyp') {
      const bytes = await source.slice(box.contentStart, Math.min(box.end - box.contentStart, 256))

      header.majorBrand = bytes.toString('latin1', 0, 4)

      for (let offset = 8; offset + 4 <= bytes.length; offset += 4) {
        header.compatibleBrands.push(bytes.toString('latin1', offset, offset + 4))
      }
    } else if (box.type === 'moov') {
      // mdat is stepped over by its own size, so a trailing moov costs no extra reads
      moov = box
      break
    }
  }

  if (!moov) {
    throw new Error('No moov box')
  }

  const trakBoxes = new Map<number, BoxHeader>()
  const chapterTrackIds: number[] = []
  let chpl: BoxHeader | null = null

  for await (const box of boxes(source, moov.contentStart, moov.end)) {
    if (box.type === 'mvhd') {
      await readMovieHeader(source, box, header)
    } else if (box.type === 'trak') {
      const track = await readTrack(source, box)

      header.tracks.push(track)
      trakBoxes.set(track.id, box)
      chapterTrackIds.push(...(await readChapterReferences(source, box)))
    } else if (box.type === 'meta') {
      Object.assign(header.keyedMetadata, await readKeyedMetadata(source, box))
    } else if (box.type === 'udta') {
      chpl = await child(source, box, 'chpl')
    }
  }

  header.chapters = await readChapters(source, header, trakBoxes, chapterTrackIds, chpl)

  // A chapter text track is never a subtitle the user can pick, so it leaves the track list
  header.tracks = header.tracks.filter((track) => !chapterTrackIds.includes(track.id))
  header.bytesRead = source.bytesRead

  return header
}

/**
 * Chapters come from the Nero `chpl` box that HandBrake and ffmpeg write, and
 * failing that from the text track a `tref/chap` points at, which is what
 * QuickTime writes.
 */
async function readChapters(
  source: ByteSource,
  header: Mp4Header,
  trakBoxes: Map<number, BoxHeader>,
  chapterTrackIds: number[],
  chpl: BoxHeader | null,
): Promise<Mp4Chapter[]> {
  if (chpl) {
    const chapters = await readNeroChapters(source, chpl)

    if (chapters.length) {
      return chapters
    }
  }

  for (const id of chapterTrackIds) {
    const trak = trakBoxes.get(id)
    const track = header.tracks.find((candidate) => candidate.id === id)

    if (!trak || !track?.timescale) {
      continue
    }

    const chapters = await readChapterTrack(source, trak, track.timescale)

    if (chapters.length) {
      return chapters
    }
  }

  return []
}

// The track ids a `tref/chap` names, which is how a chapter text track is attached.
async function readChapterReferences(source: ByteSource, trak: BoxHeader): Promise<number[]> {
  const tref = await child(source, trak, 'tref')
  const chap = tref && (await child(source, tref, 'chap'))

  if (!chap) {
    return []
  }

  const bytes = await source.slice(chap.contentStart, Math.min(chap.end - chap.contentStart, 64))
  const ids: number[] = []

  for (let offset = 0; offset + 4 <= bytes.length; offset += 4) {
    ids.push(bytes.readUInt32BE(offset))
  }

  return ids
}

/**
 * The Nero chapter list: a count, then a 64-bit start in 100 nanosecond units
 * and a length-prefixed title per chapter. Version 1 inserts a spare uint32.
 */
async function readNeroChapters(source: ByteSource, chpl: BoxHeader): Promise<Mp4Chapter[]> {
  const bytes = await source.slice(chpl.contentStart, Math.min(chpl.end - chpl.contentStart, MAX_CHAPTER_BYTES))

  if (bytes.length < 5) {
    return []
  }

  let offset = bytes[0] === 0 ? 4 : 8

  if (offset >= bytes.length) {
    return []
  }

  const count = bytes[offset]
  const chapters: Mp4Chapter[] = []

  offset += 1

  for (let index = 0; index < count && chapters.length < MAX_CHAPTERS; index++) {
    if (offset + 9 > bytes.length) {
      break
    }

    const start = Number(bytes.readBigUInt64BE(offset))
    const length = bytes[offset + 8]

    offset += 9

    if (offset + length > bytes.length) {
      break
    }

    const title = bytes.toString('utf8', offset, offset + Math.min(length, MAX_CHAPTER_TITLE_BYTES))

    offset += length

    chapters.push({ startMs: Math.round(start / NERO_UNITS_PER_MS), title: title || undefined })
  }

  return chapters
}

/**
 * Reads the titles out of a chapter text track. Its samples live in mdat, but
 * one title is a few dozen bytes, so only those exact ranges are read.
 */
async function readChapterTrack(source: ByteSource, trak: BoxHeader, timescale: number): Promise<Mp4Chapter[]> {
  const mdia = await child(source, trak, 'mdia')
  const minf = mdia && (await child(source, mdia, 'minf'))
  const stbl = minf && (await child(source, minf, 'stbl'))

  if (!stbl) {
    return []
  }

  const durations = await readSampleDurations(source, stbl)
  const sizes = await readSampleSizes(source, stbl)
  const offsets = await readSampleOffsets(source, stbl, sizes)
  const chapters: Mp4Chapter[] = []

  let elapsed = 0

  for (let index = 0; index < sizes.length && index < MAX_CHAPTERS; index++) {
    const duration = durations[index] ?? 0
    const offset = offsets[index]
    let title: string | undefined

    if (offset !== undefined && sizes[index] >= 2) {
      const bytes = await source.slice(offset, Math.min(sizes[index], MAX_CHAPTER_TITLE_BYTES))

      if (bytes.length >= 2) {
        title = decodeChapterText(bytes.subarray(2, 2 + Math.min(bytes.readUInt16BE(0), bytes.length - 2)))
      }
    }

    chapters.push({
      startMs: Math.round((elapsed / timescale) * 1000),
      endMs: Math.round(((elapsed + duration) / timescale) * 1000),
      title: title || undefined,
    })

    elapsed += duration
  }

  return chapters
}

// QuickTime text samples are UTF-8 unless they open with a UTF-16 byte order mark.
function decodeChapterText(bytes: Buffer): string {
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return bytes.subarray(2).toString('utf16le')
  }

  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return bytes.subarray(2).swap16().toString('utf16le')
  }

  return bytes.toString('utf8').replace(/\0+$/, '')
}

// Expands the run-length stts table into one duration per sample.
async function readSampleDurations(source: ByteSource, stbl: BoxHeader): Promise<number[]> {
  const stts = await child(source, stbl, 'stts')

  if (!stts) {
    return []
  }

  const bytes = await source.slice(stts.contentStart, Math.min(stts.end - stts.contentStart, MAX_CHAPTER_BYTES))
  const durations: number[] = []

  for (let offset = 8; offset + 8 <= bytes.length && durations.length < MAX_CHAPTERS; offset += 8) {
    const count = bytes.readUInt32BE(offset)
    const delta = bytes.readUInt32BE(offset + 4)

    for (let index = 0; index < count && durations.length < MAX_CHAPTERS; index++) {
      durations.push(delta)
    }
  }

  return durations
}

async function readSampleSizes(source: ByteSource, stbl: BoxHeader): Promise<number[]> {
  const stsz = await child(source, stbl, 'stsz')

  if (!stsz) {
    return []
  }

  const bytes = await source.slice(stsz.contentStart, Math.min(stsz.end - stsz.contentStart, MAX_CHAPTER_BYTES))

  if (bytes.length < 12) {
    return []
  }

  const uniformSize = bytes.readUInt32BE(4)
  const count = Math.min(bytes.readUInt32BE(8), MAX_CHAPTERS)

  if (uniformSize > 0) {
    return new Array(count).fill(uniformSize)
  }

  const sizes: number[] = []

  for (let index = 0; index < count && 12 + index * 4 + 4 <= bytes.length; index++) {
    sizes.push(bytes.readUInt32BE(12 + index * 4))
  }

  return sizes
}

/**
 * Resolves each sample's absolute file offset from the chunk tables. Sample
 * offsets are chunk offset plus the sizes of the samples before it in its chunk.
 */
async function readSampleOffsets(source: ByteSource, stbl: BoxHeader, sizes: number[]): Promise<number[]> {
  const stsc = await child(source, stbl, 'stsc')
  const stco = (await child(source, stbl, 'stco')) ?? (await child(source, stbl, 'co64'))

  if (!stsc || !stco) {
    return []
  }

  const stscBytes = await source.slice(stsc.contentStart, Math.min(stsc.end - stsc.contentStart, MAX_CHAPTER_BYTES))
  const stcoBytes = await source.slice(stco.contentStart, Math.min(stco.end - stco.contentStart, MAX_CHAPTER_BYTES))
  const wide = stco.type === 'co64'
  const chunkCount = Math.min(stcoBytes.readUInt32BE(4), MAX_CHAPTERS)
  const runs: { firstChunk: number, samplesPerChunk: number }[] = []

  for (let offset = 8; offset + 12 <= stscBytes.length; offset += 12) {
    runs.push({ firstChunk: stscBytes.readUInt32BE(offset), samplesPerChunk: stscBytes.readUInt32BE(offset + 4) })
  }

  const offsets: number[] = []

  let sample = 0
  let run = 0

  for (let chunk = 1; chunk <= chunkCount && sample < sizes.length; chunk++) {
    while (run + 1 < runs.length && runs[run + 1].firstChunk <= chunk) {
      run++
    }

    const perChunk = runs[run]?.samplesPerChunk ?? 0
    const entry = 8 + (chunk - 1) * (wide ? 8 : 4)

    if (entry + (wide ? 8 : 4) > stcoBytes.length) {
      break
    }

    let position = wide ? Number(stcoBytes.readBigUInt64BE(entry)) : stcoBytes.readUInt32BE(entry)

    for (let index = 0; index < perChunk && sample < sizes.length; index++) {
      offsets.push(position)
      position += sizes[sample]
      sample++
    }
  }

  return offsets
}

// Iterates the direct children of a box range, honouring 64-bit largesize.
async function* boxes(source: ByteSource, from: number, to: number, depth = 0): AsyncGenerator<BoxHeader> {
  if (depth > MAX_BOX_DEPTH) {
    return
  }

  let position = from

  while (position + 8 <= to) {
    const head = await source.slice(position, 16)

    if (head.length < 8) {
      return
    }

    const type = head.toString('latin1', 4, 8)
    let size = head.readUInt32BE(0)
    let headerBytes = 8

    if (size === 1) {
      if (head.length < 16) {
        return
      }

      size = Number(head.readBigUInt64BE(8))
      headerBytes = 16
    } else if (size === 0) {
      size = to - position
    }

    if (size < headerBytes || position + size > to) {
      return
    }

    yield {
      type,
      start: position,
      contentStart: position + headerBytes,
      end: position + size,
    }

    position += size
  }
}

// Finds the first direct child of the given type, or null.
async function child(source: ByteSource, parent: BoxHeader, type: string): Promise<BoxHeader | null> {
  for await (const box of boxes(source, parent.contentStart, parent.end)) {
    if (box.type === type) {
      return box
    }
  }

  return null
}

async function readMovieHeader(source: ByteSource, box: BoxHeader, header: Mp4Header): Promise<void> {
  const bytes = await source.slice(box.contentStart, Math.min(box.end - box.contentStart, 120))

  if (bytes.length < 20) {
    return
  }

  const version = bytes[0]
  const created = version === 1 ? Number(bytes.readBigUInt64BE(4)) : bytes.readUInt32BE(4)
  const timescale = version === 1 ? bytes.readUInt32BE(20) : bytes.readUInt32BE(12)
  const duration = version === 1 ? Number(bytes.readBigUInt64BE(24)) : bytes.readUInt32BE(16)

  if (timescale > 0 && duration > 0 && duration !== 0xffffffff) {
    header.durationSeconds = duration / timescale
  }

  if (created > 0) {
    header.creationTime = new Date(MOVIE_EPOCH_MS + created * 1000)
  }
}

async function readTrack(source: ByteSource, trak: BoxHeader): Promise<Mp4Track> {
  const track: Mp4Track = {
    id: 0,
    kind: 'other',
    handler: '',
    isEnabled: true,
  }

  const tkhd = await child(source, trak, 'tkhd')

  if (tkhd) {
    await readTrackHeader(source, tkhd, track)
  }

  const mdia = await child(source, trak, 'mdia')

  if (!mdia) {
    return track
  }

  const mdhd = await child(source, mdia, 'mdhd')

  if (mdhd) {
    await readMediaHeader(source, mdhd, track)
  }

  const hdlr = await child(source, mdia, 'hdlr')

  if (hdlr) {
    const bytes = await source.slice(hdlr.contentStart, Math.min(hdlr.end - hdlr.contentStart, MAX_STRING_BYTES))

    if (bytes.length >= 12) {
      track.handler = bytes.toString('latin1', 8, 12)
      track.kind = HANDLER_KINDS[track.handler] ?? 'other'
      track.name = readHandlerName(bytes)
    }
  }

  const minf = await child(source, mdia, 'minf')
  const stbl = minf && (await child(source, minf, 'stbl'))
  const stsd = stbl && (await child(source, stbl, 'stsd'))

  if (stsd) {
    await readSampleDescription(source, stsd, track)
  }

  return track
}

async function readTrackHeader(source: ByteSource, box: BoxHeader, track: Mp4Track): Promise<void> {
  const bytes = await source.slice(box.contentStart, Math.min(box.end - box.contentStart, 200))

  if (bytes.length < 84) {
    return
  }

  const version = bytes[0]
  const flags = bytes.readUIntBE(1, 3)

  track.isEnabled = (flags & 0x1) !== 0
  track.id = version === 1 ? bytes.readUInt32BE(20) : bytes.readUInt32BE(12)

  // reserved(8) layer(2) alternate_group(2) volume(2) reserved(2) then the 3x3 matrix
  let offset = version === 1 ? 4 + 8 + 8 + 4 + 4 + 8 : 4 + 4 + 4 + 4 + 4 + 4
  offset += 8 + 2 + 2 + 2 + 2

  if (offset + 44 > bytes.length) {
    return
  }

  const a = bytes.readInt32BE(offset) / 65536
  const b = bytes.readInt32BE(offset + 4) / 65536

  if (a !== 0 || b !== 0) {
    const degrees = Math.round((Math.atan2(b, a) * 180) / Math.PI)
    track.rotation = ((degrees % 360) + 360) % 360
  }

  const width = bytes.readUInt32BE(offset + 36) / 65536
  const height = bytes.readUInt32BE(offset + 40) / 65536

  if (width > 0 && height > 0) {
    track.width = Math.round(width)
    track.height = Math.round(height)
  }
}

async function readMediaHeader(source: ByteSource, box: BoxHeader, track: Mp4Track): Promise<void> {
  const bytes = await source.slice(box.contentStart, Math.min(box.end - box.contentStart, 64))

  if (bytes.length < 20) {
    return
  }

  const version = bytes[0]
  const timescale = version === 1 ? bytes.readUInt32BE(20) : bytes.readUInt32BE(12)
  const duration = version === 1 ? Number(bytes.readBigUInt64BE(24)) : bytes.readUInt32BE(16)
  const languageOffset = version === 1 ? 32 : 20

  if (timescale > 0) {
    track.timescale = timescale
  }

  if (timescale > 0 && duration > 0 && duration !== 0xffffffff) {
    track.durationSeconds = duration / timescale
  }

  if (languageOffset + 2 <= bytes.length) {
    track.language = decodePackedLanguage(bytes.readUInt16BE(languageOffset))
  }
}

// ISO-639-2 packed as three 5-bit letters offset from 0x60.
function decodePackedLanguage(packed: number): string | undefined {
  const letters = [(packed >> 10) & 0x1f, (packed >> 5) & 0x1f, packed & 0x1f]

  if (letters.some((letter) => letter < 1 || letter > 26)) {
    return undefined
  }

  const language = letters.map((letter) => String.fromCharCode(letter + 0x60)).join('')

  return language === 'und' ? undefined : language
}

// hdlr carries a trailing name, C-string in QuickTime and a counted string in ISO BMFF.
function readHandlerName(bytes: Buffer): string | undefined {
  if (bytes.length <= 24) {
    return undefined
  }

  const tail = bytes.subarray(24)
  const terminator = tail.indexOf(0)
  const name = tail.toString('utf8', 0, terminator === -1 ? tail.length : terminator).trim()

  return name.length ? name : undefined
}

async function readSampleDescription(source: ByteSource, stsd: BoxHeader, track: Mp4Track): Promise<void> {
  const entriesStart = stsd.contentStart + 8

  for await (const entry of boxes(source, entriesStart, stsd.end)) {
    track.codec = CODECS[entry.type] ?? entry.type.trim()

    const size = Math.min(entry.end - entry.start, MAX_SAMPLE_ENTRY_BYTES)
    const bytes = await source.slice(entry.start, size)

    if (track.kind === 'video' && bytes.length >= 46) {
      const width = bytes.readUInt16BE(32)
      const height = bytes.readUInt16BE(34)

      if (width > 0 && height > 0 && !track.width) {
        track.width = width
        track.height = height
      }
    }

    if (track.kind === 'audio' && bytes.length >= 36) {
      track.channels = bytes.readUInt16BE(24)
      track.sampleRate = bytes.readUInt32BE(32) / 65536
    }

    track.codecString = buildCodecString(entry.type, bytes)

    // One entry is enough; multi-entry stsd means a codec change mid-track, which is rare
    break
  }
}

/**
 * Best-effort RFC 6381 codec string. The browser gate calls canPlayType with
 * it, so a wrong string is worse than none: only the configuration records we
 * can read exactly produce one.
 */
function buildCodecString(format: string, entry: Buffer): string | undefined {
  if (format === 'mp4a') {
    // AAC-LC is what every mp4a in a browser-playable file is in practice
    return 'mp4a.40.2'
  }

  if (format === 'ac-3' || format === 'ec-3' || format === 'Opus' || format === 'fLaC') {
    return format === 'Opus' ? 'opus' : format === 'fLaC' ? 'flac' : format
  }

  if (format === 'avc1' || format === 'avc3') {
    const config = findConfigBox(entry, 'avcC')

    if (config && config.length >= 4) {
      return `${format}.${config.toString('hex', 1, 4)}`
    }

    return undefined
  }

  if (format === 'hvc1' || format === 'hev1') {
    const config = findConfigBox(entry, 'hvcC')

    return config ? buildHevcCodecString(format, config) : undefined
  }

  return undefined
}

/**
 * Finds a codec configuration record inside a sample entry. Sample entries have
 * a fixed-size preamble that differs per handler, so the box is located by its
 * type and confirmed by the size that precedes it rather than by walking.
 */
function findConfigBox(entry: Buffer, type: string): Buffer | null {
  const marker = Buffer.from(type, 'latin1')
  let from = 8

  while (from < entry.length) {
    const found = entry.indexOf(marker, from)

    if (found < 4) {
      return null
    }

    const size = entry.readUInt32BE(found - 4)

    if (size >= 8 && found - 4 + size <= entry.length) {
      return entry.subarray(found + 4, found - 4 + size)
    }

    from = found + 4
  }

  return null
}

export function buildHevcCodecString(format: string, config: Buffer): string | undefined {
  if (config.length < 13) {
    return undefined
  }

  const profileSpace = (config[1] >> 6) & 0x3
  const tierFlag = (config[1] >> 5) & 0x1
  const profileIdc = config[1] & 0x1f
  const compatibility = config.readUInt32BE(2)
  const levelIdc = config[12]

  // The compatibility flags travel bit-reversed in the codec string
  let reversed = 0

  for (let bit = 0; bit < 32; bit++) {
    reversed = (reversed << 1) | ((compatibility >>> bit) & 1)
  }

  const constraints: string[] = []

  // The six constraint indicator bytes follow the four compatibility bytes
  for (let index = 6; index <= 11; index++) {
    constraints.push(config[index].toString(16).padStart(2, '0'))
  }

  while (constraints.length && constraints[constraints.length - 1] === '00') {
    constraints.pop()
  }

  const space = ['', 'A', 'B', 'C'][profileSpace]
  const tier = tierFlag ? 'H' : 'L'
  const parts = [
    `${format}.${space}${profileIdc}`,
    (reversed >>> 0).toString(16),
    `${tier}${levelIdc}`,
    ...constraints,
  ]

  return parts.join('.')
}

/**
 * Reads Apple keyed metadata (`moov/meta` with a `keys` table and an indexed
 * `ilst`). This is where `com.apple.quicktime.creationdate` lives, the only
 * timestamp in an MP4 that carries a timezone offset.
 */
async function readKeyedMetadata(source: ByteSource, meta: BoxHeader): Promise<Record<string, string | number>> {
  const result: Record<string, string | number> = {}

  /*
    meta is a full box in ISO BMFF and a plain box in QuickTime. Sniffing the
    first child's type is the only reliable way to tell the two apart.
  */
  const probe = await source.slice(meta.contentStart, 12)
  const isFullBox = probe.length >= 12 && !/^[a-zA-Z0-9]{4}$/.test(probe.toString('latin1', 4, 8))
  const contentStart = meta.contentStart + (isFullBox ? 4 : 0)

  let keys: string[] = []
  let ilst: BoxHeader | null = null

  for await (const box of boxes(source, contentStart, meta.end)) {
    if (box.type === 'keys') {
      keys = await readKeysTable(source, box)
    } else if (box.type === 'ilst') {
      ilst = box
    }
  }

  if (!ilst || !keys.length) {
    return result
  }

  for await (const item of boxes(source, ilst.contentStart, ilst.end)) {
    // The item's box type is the 1-based index into the keys table
    const index = Buffer.from(item.type, 'latin1').readUInt32BE(0) - 1
    const key = keys[index]

    if (!key) {
      continue
    }

    const data = await child(source, item, 'data')

    if (!data) {
      continue
    }

    const bytes = await source.slice(data.contentStart, Math.min(data.end - data.contentStart, MAX_STRING_BYTES))

    if (bytes.length < 8) {
      continue
    }

    const wellKnownType = bytes.readUInt32BE(0) & 0xffffff
    const payload = bytes.subarray(8)

    if (wellKnownType === 1) {
      result[key] = payload.toString('utf8')
    } else if (wellKnownType === 21 || wellKnownType === 22) {
      result[key] = payload.length <= 6 ? Number(payload.readUIntBE(0, payload.length)) : 0
    } else if (wellKnownType === 23 && payload.length === 4) {
      result[key] = payload.readFloatBE(0)
    } else if (wellKnownType === 24 && payload.length === 8) {
      result[key] = payload.readDoubleBE(0)
    }
  }

  return result
}

async function readKeysTable(source: ByteSource, box: BoxHeader): Promise<string[]> {
  const bytes = await source.slice(box.contentStart, Math.min(box.end - box.contentStart, MAX_STRING_BYTES))
  const keys: string[] = []

  let offset = 8

  while (offset + 8 <= bytes.length && keys.length < MAX_KEYS) {
    const size = bytes.readUInt32BE(offset)

    if (size < 8 || offset + size > bytes.length) {
      break
    }

    keys.push(bytes.toString('utf8', offset + 8, offset + size))
    offset += size
  }

  return keys
}
