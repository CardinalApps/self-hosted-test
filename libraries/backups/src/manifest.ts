import { MANIFEST_FORMAT_VERSION } from './constants'
import { ManifestFormatError, ManifestTruncatedError } from './errors'
import { compressStream, decompressStream } from './zstd'
import type {
  ByteSource,
  EntrySource,
  ManifestEntry,
  ManifestHeader,
  ManifestReader,
} from './types'

// A manifest is zstd-compressed JSON-lines: line 0 is the header, every line after it is one
// ManifestEntry, and every line — including the last — ends in `\n`. The terminator is what lets a
// reader tell a complete manifest from a partial download.

const SECTIONS = new Set(['music', 'photos'])

// Lines are handed to the compressor in batches so neither side ever holds the whole manifest.
const WRITE_BATCH_LINES = 1000

export function writeManifest(header: ManifestHeader, entries: EntrySource): AsyncGenerator<Uint8Array> {
  return compressStream(encodeLines(header, entries))
}

// Resolves once the header has been read and validated; the returned `entries` iterator streams the
// rest of the manifest lazily.
export async function openManifest(source: ByteSource): Promise<ManifestReader> {
  const lines = decodeLines(decompressStream(source))
  const first = await lines.next()

  if (first.done) throw new ManifestTruncatedError('manifest is empty — no header line')

  return { header: parseHeader(first.value), entries: parseEntries(lines) }
}

async function *encodeLines(header: ManifestHeader, entries: EntrySource): AsyncGenerator<Uint8Array> {
  const encoder = new TextEncoder()
  let batch = `${JSON.stringify(assertHeader(header))}\n`
  let lines = 1

  for await (const entry of entries) {
    batch += `${JSON.stringify(assertEntry(entry))}\n`
    lines++
    if (lines >= WRITE_BATCH_LINES) {
      yield encoder.encode(batch)
      batch = ''
      lines = 0
    }
  }

  if (batch.length > 0) yield encoder.encode(batch)
}

async function *decodeLines(source: AsyncIterable<Uint8Array>): AsyncGenerator<string> {
  const decoder = new TextDecoder('utf-8')
  let buffer = ''

  for await (const chunk of source) {
    buffer += decoder.decode(chunk, { stream: true })
    let start = 0
    for (;;) {
      const newline = buffer.indexOf('\n', start)
      if (newline === -1) break
      yield buffer.slice(start, newline)
      start = newline + 1
    }
    buffer = buffer.slice(start)
  }

  buffer += decoder.decode()
  if (buffer.length > 0) throw new ManifestTruncatedError('manifest ended mid-line')
}

async function *parseEntries(lines: AsyncGenerator<string>): AsyncGenerator<ManifestEntry> {
  for await (const line of lines) {
    if (line.length === 0) continue
    yield parseEntry(line)
  }
}

function parseHeader(line: string): ManifestHeader {
  return validateHeader(parseJsonObject(line, 'header'))
}

function parseEntry(line: string): ManifestEntry {
  return validateEntry(parseJsonObject(line, 'entry'))
}

function validateHeader(raw: Record<string, unknown>): ManifestHeader {
  if (typeof raw.v !== 'number' || !Number.isInteger(raw.v) || raw.v < 1) {
    throw new ManifestFormatError('manifest header is missing a positive integer format version')
  }
  if (raw.v > MANIFEST_FORMAT_VERSION) {
    throw new ManifestFormatError(`manifest format version ${raw.v} is newer than this reader supports`)
  }
  if (typeof raw.backupId !== 'string' || raw.backupId.length === 0) {
    throw new ManifestFormatError('manifest header is missing backupId')
  }
  if (typeof raw.createdAt !== 'string' || Number.isNaN(Date.parse(raw.createdAt))) {
    throw new ManifestFormatError('manifest header is missing a valid createdAt timestamp')
  }

  return { v: raw.v, backupId: raw.backupId, createdAt: raw.createdAt }
}

function validateEntry(raw: Record<string, unknown>): ManifestEntry {
  requireString(raw, 'path')
  requireNumber(raw, 'size')
  requireNumber(raw, 'mtime')
  requireString(raw, 'sha256')
  requireString(raw, 'contentId')
  requireNullableString(raw, 'libraryId')
  requireNullableString(raw, 'libraryName')

  if (typeof raw.section !== 'string' || !SECTIONS.has(raw.section)) {
    throw new ManifestFormatError(`manifest entry has an unknown section: ${JSON.stringify(raw.section)}`)
  }

  return {
    path: raw.path as string,
    section: raw.section as ManifestEntry['section'],
    libraryId: raw.libraryId as string | null,
    libraryName: raw.libraryName as string | null,
    size: raw.size as number,
    mtime: raw.mtime as number,
    sha256: raw.sha256 as string,
    contentId: raw.contentId as string,
  }
}

function parseJsonObject(line: string, what: string): Record<string, unknown> {
  let parsed: unknown
  try {
    parsed = JSON.parse(line)
  } catch (err) {
    throw new ManifestFormatError(`manifest ${what} is not valid JSON`, { cause: err })
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new ManifestFormatError(`manifest ${what} is not a JSON object`)
  }
  return parsed as Record<string, unknown>
}

function requireString(raw: Record<string, unknown>, field: string): void {
  if (typeof raw[field] !== 'string') {
    throw new ManifestFormatError(`manifest entry is missing a string ${field}`)
  }
}

function requireNumber(raw: Record<string, unknown>, field: string): void {
  if (typeof raw[field] !== 'number' || !Number.isFinite(raw[field])) {
    throw new ManifestFormatError(`manifest entry is missing a numeric ${field}`)
  }
}

function requireNullableString(raw: Record<string, unknown>, field: string): void {
  if (!(field in raw) || (raw[field] !== null && typeof raw[field] !== 'string')) {
    throw new ManifestFormatError(`manifest entry is missing ${field} (expected a string or null)`)
  }
}

// Writer-side validation: a malformed entry must fail before it reaches storage, where it would
// only surface at restore time. Validating also normalizes key order, so the same snapshot always
// serializes to the same bytes.
function assertEntry(entry: ManifestEntry): ManifestEntry {
  return validateEntry(entry as unknown as Record<string, unknown>)
}

function assertHeader(header: ManifestHeader): ManifestHeader {
  return validateHeader(header as unknown as Record<string, unknown>)
}
