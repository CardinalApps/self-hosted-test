import { ByteSource } from './byte-source'

export type MkvTrack = {
  number: number,
  type: 'video' | 'audio' | 'subtitle' | 'other',
  codecId?: string,
  language?: string,
  name?: string,
  isEnabled: boolean,
  isDefault: boolean,
  isForced: boolean,
  isHearingImpaired: boolean,
  pixelWidth?: number,
  pixelHeight?: number,
  displayWidth?: number,
  displayHeight?: number,
  channels?: number,
  sampleRate?: number,
  bitDepth?: number,
  // Nanoseconds per frame, the only frame rate a Matroska header states
  defaultDurationNanos?: number,
}

export type MkvTag = {
  level: string,
  name: string,
  value: string,
}

export type MkvAttachment = {
  name?: string,
  mime: string,
  data: Buffer,
}

export type MkvChapter = {
  startMs: number,
  endMs?: number,
  title?: string,
}

export type MkvHeader = {
  docType: string,
  title?: string,
  durationSeconds?: number,
  dateUtc?: Date,
  muxingApp?: string,
  writingApp?: string,
  tracks: MkvTrack[],
  tags: MkvTag[],
  attachments: MkvAttachment[],
  chapters: MkvChapter[],
  // True once the walk reached a Cluster, so the specs can prove it stopped there
  reachedCluster: boolean,
  bytesRead: number,
}

const ID = {
  ebml: '1a45dfa3',
  docType: '4282',
  segment: '18538067',
  seekHead: '114d9b74',
  seek: '4dbb',
  seekId: '53ab',
  seekPosition: '53ac',
  info: '1549a966',
  timestampScale: '2ad7b1',
  duration: '4489',
  title: '7ba9',
  dateUtc: '4461',
  muxingApp: '4d80',
  writingApp: '5741',
  tracks: '1654ae6b',
  trackEntry: 'ae',
  trackNumber: 'd7',
  trackType: '83',
  flagEnabled: 'b9',
  flagDefault: '88',
  flagForced: '55aa',
  flagHearingImpaired: '55ab',
  codecId: '86',
  language: '22b59c',
  languageBcp47: '22b59d',
  name: '536e',
  defaultDuration: '23e383',
  video: 'e0',
  pixelWidth: 'b0',
  pixelHeight: 'ba',
  displayWidth: '54b0',
  displayHeight: '54ba',
  audio: 'e1',
  samplingFrequency: 'b5',
  channels: '9f',
  bitDepth: '6264',
  cluster: '1f43b675',
  cues: '1c53bb6b',
  tags: '1254c367',
  tag: '7373',
  targets: '63c0',
  targetTypeValue: '68ca',
  tagTrackUid: '63c5',
  tagAttachmentUid: '63c6',
  simpleTag: '67c8',
  tagName: '45a3',
  tagString: '4487',
  attachments: '1941a469',
  attachedFile: '61a7',
  fileName: '466e',
  fileMediaType: '4660',
  fileData: '465c',
  chapters: '1043a770',
  editionEntry: '45b9',
  chapterAtom: 'b6',
  chapterTimeStart: '91',
  chapterTimeEnd: '92',
  chapterDisplay: '80',
  chapString: '85',
}

const MAX_STRING_BYTES = 4 * 1024
const MAX_ATTACHMENT_BYTES = 8 * 1024 * 1024
const MAX_TAGS = 512
const MAX_CHAPTERS = 1024
const MAX_SEEK_HOPS = 8
const DEFAULT_TIMESTAMP_SCALE = 1_000_000

type ElementHeader = {
  id: string,
  contentStart: number,
  contentSize: number | null,
  end: number | null,
}

// The number of bytes an EBML variable-size integer occupies, from its first byte.
function vintLength(first: number): number {
  for (let length = 1; length <= 8; length++) {
    if (first & (0x80 >> (length - 1))) {
      return length
    }
  }

  return 0
}

/**
 * Walks the header of a Matroska or WebM file. Cluster and Cues are never
 * entered; the walk stops at the first Cluster and only comes back for Tags,
 * Attachments or Chapters that a SeekHead places behind it.
 */
export async function readMkvHeader(source: ByteSource): Promise<MkvHeader> {
  const header: MkvHeader = {
    docType: '',
    tracks: [],
    tags: [],
    attachments: [],
    chapters: [],
    reachedCluster: false,
    bytesRead: 0,
  }

  const ebml = await readHeader(source, 0, source.size)

  if (!ebml || ebml.id !== ID.ebml) {
    throw new Error('Not an EBML file')
  }

  header.docType = (await readString(source, ebml, ID.docType)) ?? ''

  const segment = await findSegment(source, ebml.end ?? source.size)

  if (!segment) {
    throw new Error('No EBML Segment')
  }

  const segmentEnd = segment.end ?? source.size
  const seekTargets = new Map<string, number>()
  const seen = new Set<string>()
  let timestampScale = DEFAULT_TIMESTAMP_SCALE
  let rawDuration: number | undefined

  // Reads one top-level Segment child into the result.
  const consume = async (element: ElementHeader): Promise<void> => {
    seen.add(element.id)

    switch (element.id) {
      case ID.seekHead:
        await readSeekHead(source, element, segment.contentStart, seekTargets)
        break

      case ID.info: {
        timestampScale = (await readUint(source, element, ID.timestampScale)) ?? DEFAULT_TIMESTAMP_SCALE
        rawDuration = await readFloat(source, element, ID.duration)
        header.title = await readString(source, element, ID.title)
        header.muxingApp = await readString(source, element, ID.muxingApp)
        header.writingApp = await readString(source, element, ID.writingApp)

        const dateNanos = await readInt(source, element, ID.dateUtc)

        if (dateNanos !== undefined) {
          header.dateUtc = new Date(Date.UTC(2001, 0, 1) + Math.round(dateNanos / 1e6))
        }
        break
      }

      case ID.tracks:
        header.tracks = await readTracks(source, element)
        break

      case ID.tags:
        header.tags = await readTags(source, element)
        break

      case ID.attachments:
        header.attachments = await readAttachments(source, element)
        break

      case ID.chapters:
        header.chapters = await readChapters(source, element)
        break
    }
  }

  let position = segment.contentStart

  while (position < segmentEnd) {
    const element = await readHeader(source, position, segmentEnd)

    if (!element) {
      break
    }

    if (element.id === ID.cluster) {
      header.reachedCluster = true
      break
    }

    if (element.id !== ID.cues) {
      await consume(element)
    }

    if (element.end === null) {
      break
    }

    position = element.end
  }

  // mkvmerge writes a second SeekHead at the end of the file, and late Tags are listed only there
  const visitedSeekHeads = new Set<number>([segment.contentStart])

  for (let hop = 0; hop < MAX_SEEK_HOPS; hop++) {
    const next = seekTargets.get(ID.seekHead)

    if (next === undefined || visitedSeekHeads.has(next)) {
      break
    }

    visitedSeekHeads.add(next)
    seekTargets.delete(ID.seekHead)

    const element = await readHeader(source, next, segmentEnd)

    if (element && element.id === ID.seekHead) {
      await readSeekHead(source, element, segment.contentStart, seekTargets)
    }
  }

  /*
    Everything behind the first cluster is only reachable through the SeekHead,
    and only these three elements are worth the extra seeks.
  */
  for (const id of [ID.tags, ID.attachments, ID.chapters]) {
    if (seen.has(id) || !seekTargets.has(id)) {
      continue
    }

    const element = await readHeader(source, seekTargets.get(id), segmentEnd)

    if (element && element.id === id) {
      await consume(element)
    }
  }

  if (rawDuration !== undefined) {
    header.durationSeconds = (rawDuration * timestampScale) / 1e9
  }

  header.bytesRead = source.bytesRead

  return header
}

// Reads one element header at `position`, or null when nothing valid is there.
async function readHeader(source: ByteSource, position: number, limit: number): Promise<ElementHeader | null> {
  if (position === undefined || position < 0 || position >= limit) {
    return null
  }

  const bytes = await source.slice(position, 12)

  if (bytes.length < 2) {
    return null
  }

  const idLength = vintLength(bytes[0])

  if (!idLength || idLength > 4 || idLength + 1 > bytes.length) {
    return null
  }

  const id = bytes.toString('hex', 0, idLength)
  const sizeLength = vintLength(bytes[idLength])

  if (!sizeLength || idLength + sizeLength > bytes.length) {
    return null
  }

  let size = bytes[idLength] & (0xff >> sizeLength)
  let allOnes = size === (0xff >> sizeLength)

  for (let i = 1; i < sizeLength; i++) {
    const byte = bytes[idLength + i]
    size = size * 256 + byte
    allOnes = allOnes && byte === 0xff
  }

  const contentStart = position + idLength + sizeLength
  const contentSize = allOnes ? null : size

  return {
    id,
    contentStart,
    contentSize,
    end: contentSize === null ? null : contentStart + contentSize,
  }
}

// Finds the Segment element, skipping any Void or CRC padding after the EBML header.
async function findSegment(source: ByteSource, from: number): Promise<ElementHeader | null> {
  let position = from

  while (position < source.size) {
    const element = await readHeader(source, position, source.size)

    if (!element) {
      return null
    }

    if (element.id === ID.segment) {
      return element
    }

    if (element.end === null) {
      return null
    }

    position = element.end
  }

  return null
}

/**
 * Iterates the direct children of a master element. `element.end` of null means
 * an unknown-size master, which is walked to the end of the file.
 */
async function* children(source: ByteSource, element: ElementHeader): AsyncGenerator<ElementHeader> {
  const end = element.end ?? source.size
  let position = element.contentStart

  while (position < end) {
    const child = await readHeader(source, position, end)

    if (!child || child.end === null) {
      return
    }

    yield child
    position = child.end
  }
}

// Reads a UTF-8 leaf child, capped so a corrupt size cannot allocate the file.
async function readString(source: ByteSource, parent: ElementHeader, id: string): Promise<string | undefined> {
  for await (const child of children(source, parent)) {
    if (child.id !== id) {
      continue
    }

    const bytes = await source.slice(child.contentStart, Math.min(child.contentSize, MAX_STRING_BYTES))

    return bytes.toString('utf8').replace(/\0+$/, '')
  }

  return undefined
}

async function readUint(source: ByteSource, parent: ElementHeader, id: string): Promise<number | undefined> {
  for await (const child of children(source, parent)) {
    if (child.id === id) {
      return decodeUint(await source.slice(child.contentStart, Math.min(child.contentSize, 8)))
    }
  }

  return undefined
}

async function readInt(source: ByteSource, parent: ElementHeader, id: string): Promise<number | undefined> {
  for await (const child of children(source, parent)) {
    if (child.id === id) {
      const bytes = await source.slice(child.contentStart, Math.min(child.contentSize, 8))

      if (!bytes.length) {
        return undefined
      }

      let value = bytes[0] & 0x80 ? bytes[0] - 256 : bytes[0]

      for (let i = 1; i < bytes.length; i++) {
        value = value * 256 + bytes[i]
      }

      return value
    }
  }

  return undefined
}

async function readFloat(source: ByteSource, parent: ElementHeader, id: string): Promise<number | undefined> {
  for await (const child of children(source, parent)) {
    if (child.id !== id) {
      continue
    }

    const bytes = await source.slice(child.contentStart, Math.min(child.contentSize, 8))

    if (bytes.length === 4) {
      return bytes.readFloatBE(0)
    }

    if (bytes.length === 8) {
      return bytes.readDoubleBE(0)
    }

    return undefined
  }

  return undefined
}

function decodeUint(bytes: Buffer): number {
  let value = 0

  for (const byte of bytes) {
    value = value * 256 + byte
  }

  return value
}

// Records where the SeekHead says each top-level element lives, as an absolute offset.
async function readSeekHead(
  source: ByteSource,
  element: ElementHeader,
  segmentContentStart: number,
  targets: Map<string, number>,
): Promise<void> {
  for await (const seek of children(source, element)) {
    if (seek.id !== ID.seek) {
      continue
    }

    let seekId: string | undefined
    let seekPosition: number | undefined

    for await (const field of children(source, seek)) {
      const bytes = await source.slice(field.contentStart, Math.min(field.contentSize, 8))

      if (field.id === ID.seekId) {
        seekId = bytes.toString('hex')
      } else if (field.id === ID.seekPosition) {
        seekPosition = decodeUint(bytes)
      }
    }

    if (seekId && seekPosition !== undefined && !targets.has(seekId)) {
      targets.set(seekId, segmentContentStart + seekPosition)
    }
  }
}

const TRACK_TYPES: Record<number, MkvTrack['type']> = {
  1: 'video',
  2: 'audio',
  17: 'subtitle',
}

async function readTracks(source: ByteSource, element: ElementHeader): Promise<MkvTrack[]> {
  const tracks: MkvTrack[] = []

  for await (const entry of children(source, element)) {
    if (entry.id !== ID.trackEntry) {
      continue
    }

    const track: MkvTrack = {
      number: 0,
      type: 'other',
      isEnabled: true,
      isDefault: true,
      isForced: false,
      isHearingImpaired: false,
    }

    for await (const field of children(source, entry)) {
      switch (field.id) {
        case ID.trackNumber:
          track.number = decodeUint(await source.slice(field.contentStart, Math.min(field.contentSize, 8)))
          break

        case ID.trackType: {
          const raw = decodeUint(await source.slice(field.contentStart, Math.min(field.contentSize, 8)))
          track.type = TRACK_TYPES[raw] ?? 'other'
          break
        }

        case ID.flagEnabled:
          track.isEnabled = decodeUint(await source.slice(field.contentStart, 8)) !== 0
          break

        case ID.flagDefault:
          track.isDefault = decodeUint(await source.slice(field.contentStart, 8)) !== 0
          break

        case ID.flagForced:
          track.isForced = decodeUint(await source.slice(field.contentStart, 8)) !== 0
          break

        case ID.flagHearingImpaired:
          track.isHearingImpaired = decodeUint(await source.slice(field.contentStart, 8)) !== 0
          break

        case ID.codecId:
          track.codecId = (await source.slice(field.contentStart, Math.min(field.contentSize, MAX_STRING_BYTES)))
            .toString('utf8')
            .replace(/\0+$/, '')
          break

        case ID.language:
        case ID.languageBcp47:
          track.language = (await source.slice(field.contentStart, Math.min(field.contentSize, MAX_STRING_BYTES)))
            .toString('utf8')
            .replace(/\0+$/, '')
          break

        case ID.name:
          track.name = (await source.slice(field.contentStart, Math.min(field.contentSize, MAX_STRING_BYTES)))
            .toString('utf8')
            .replace(/\0+$/, '')
          break

        case ID.defaultDuration: {
          const bytes = await source.slice(field.contentStart, Math.min(field.contentSize, 8))
          track.defaultDurationNanos = decodeUint(bytes)
          break
        }

        case ID.video:
          track.pixelWidth = await readUint(source, field, ID.pixelWidth)
          track.pixelHeight = await readUint(source, field, ID.pixelHeight)
          track.displayWidth = await readUint(source, field, ID.displayWidth)
          track.displayHeight = await readUint(source, field, ID.displayHeight)
          break

        case ID.audio:
          track.channels = await readUint(source, field, ID.channels)
          track.sampleRate = await readFloat(source, field, ID.samplingFrequency)
          track.bitDepth = await readUint(source, field, ID.bitDepth)
          break
      }
    }

    tracks.push(track)
  }

  return tracks
}

/*
  Matroska target levels. Anything outside this set falls back to the spec's
  default level of 50, which is what an absent Targets element means too.
*/
const TARGET_LEVELS: Record<number, string> = {
  70: 'collection',
  60: 'season',
  50: 'movie',
  30: 'chapter',
}

async function readTags(source: ByteSource, element: ElementHeader): Promise<MkvTag[]> {
  const tags: MkvTag[] = []

  for await (const tag of children(source, element)) {
    if (tag.id !== ID.tag || tags.length >= MAX_TAGS) {
      continue
    }

    let level = TARGET_LEVELS[50]
    let trackScoped = false

    for await (const field of children(source, tag)) {
      if (field.id !== ID.targets) {
        continue
      }

      for await (const target of children(source, field)) {
        if (target.id === ID.targetTypeValue) {
          const raw = decodeUint(await source.slice(target.contentStart, Math.min(target.contentSize, 8)))
          level = TARGET_LEVELS[raw] ?? TARGET_LEVELS[50]
        } else if (target.id === ID.tagTrackUid || target.id === ID.tagAttachmentUid) {
          trackScoped = true
        }
      }
    }

    /*
      Per-track and per-attachment tags are muxer noise (ENCODER, DURATION per
      stream) that would otherwise overwrite the file-level keys of the same name.
    */
    if (trackScoped) {
      continue
    }

    for await (const simple of children(source, tag)) {
      if (simple.id !== ID.simpleTag) {
        continue
      }

      const name = await readString(source, simple, ID.tagName)
      const value = await readString(source, simple, ID.tagString)

      if (name && value !== undefined) {
        tags.push({ level, name, value })
      }
    }
  }

  return tags
}

async function readAttachments(source: ByteSource, element: ElementHeader): Promise<MkvAttachment[]> {
  const attachments: MkvAttachment[] = []

  for await (const file of children(source, element)) {
    if (file.id !== ID.attachedFile) {
      continue
    }

    const name = await readString(source, file, ID.fileName)
    const mime = await readString(source, file, ID.fileMediaType)

    // Fonts and other attachments are never worth reading, and the size gate comes first
    if (!mime || !mime.toLowerCase().startsWith('image/')) {
      continue
    }

    for await (const field of children(source, file)) {
      if (field.id !== ID.fileData || field.contentSize === null || field.contentSize > MAX_ATTACHMENT_BYTES) {
        continue
      }

      const data = await source.slice(field.contentStart, field.contentSize)

      attachments.push({ name, mime, data: Buffer.from(data) })
    }
  }

  return attachments
}

async function readChapters(source: ByteSource, element: ElementHeader): Promise<MkvChapter[]> {
  const chapters: MkvChapter[] = []

  for await (const edition of children(source, element)) {
    if (edition.id !== ID.editionEntry) {
      continue
    }

    for await (const atom of children(source, edition)) {
      if (atom.id !== ID.chapterAtom || chapters.length >= MAX_CHAPTERS) {
        continue
      }

      const startNanos = await readUint(source, atom, ID.chapterTimeStart)
      const endNanos = await readUint(source, atom, ID.chapterTimeEnd)

      if (startNanos === undefined) {
        continue
      }

      let title: string | undefined

      for await (const field of children(source, atom)) {
        if (field.id === ID.chapterDisplay) {
          title = title ?? (await readString(source, field, ID.chapString))
        }
      }

      chapters.push({
        startMs: Math.round(startNanos / 1e6),
        endMs: endNanos === undefined ? undefined : Math.round(endNanos / 1e6),
        title,
      })
    }
  }

  return chapters.sort((a, b) => a.startMs - b.startMs)
}
