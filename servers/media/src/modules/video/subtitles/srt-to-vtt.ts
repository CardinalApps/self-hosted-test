import * as fs from 'fs'
import * as path from 'path'

export const VTT_MIME = 'text/vtt; charset=utf-8'

// Subtitle files the server can hand a browser as WebVTT
export const ConvertibleSubtitleExtensions = ['srt', 'vtt', 'ass', 'ssa'] as const

const MAX_SUBTITLE_BYTES = 8 * 1024 * 1024
const SRT_TIMESTAMP = /(\d{1,3}):(\d{2}):(\d{2})[,.](\d{1,3})\s*-->\s*(\d{1,3}):(\d{2}):(\d{2})[,.](\d{1,3})(.*)/
const ASS_TIMESTAMP = /^(\d{1,2}):(\d{2}):(\d{2})[.,](\d{1,2})$/

// Strips a UTF-8 byte order mark and normalizes CRLF and lone CR line endings.
function normalize(text: string): string {
  return text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
}

function pad(value: number, width: number): string {
  return String(value).padStart(width, '0')
}

function formatTimestamp(hours: number, minutes: number, seconds: number, milliseconds: number): string {
  return `${pad(hours, 2)}:${pad(minutes, 2)}:${pad(seconds, 2)}.${pad(milliseconds, 3)}`
}

/**
 * Converts SubRip to WebVTT: the header, dots instead of commas in timestamps,
 * and no numeric cue counters. Anything already WebVTT passes through with only
 * its header guaranteed.
 */
export function srtToVtt(input: string): string {
  const lines = normalize(input).split('\n')
  const output: string[] = ['WEBVTT', '']

  let previousWasBlank = true

  for (let index = 0; index < lines.length; index++) {
    const line = lines[index]
    const timing = SRT_TIMESTAMP.exec(line)

    if (timing) {
      const [, h1, m1, s1, ms1, h2, m2, s2, ms2, settings] = timing
      const start = formatTimestamp(Number(h1), Number(m1), Number(s1), Number(ms1.padEnd(3, '0')))
      const end = formatTimestamp(Number(h2), Number(m2), Number(s2), Number(ms2.padEnd(3, '0')))

      output.push(`${start} --> ${end}${settings.trimEnd()}`)
      previousWasBlank = false
      continue
    }

    // A bare number on the line before a timing line is an SRT cue counter
    if (previousWasBlank && /^\d+$/.test(line.trim()) && SRT_TIMESTAMP.test(lines[index + 1] ?? '')) {
      continue
    }

    if (line.trim() === '') {
      if (previousWasBlank) {
        continue
      }

      previousWasBlank = true
      output.push('')
      continue
    }

    if (line.trim() === 'WEBVTT' || line.startsWith('WEBVTT ')) {
      continue
    }

    previousWasBlank = false
    output.push(line)
  }

  while (output.length && output[output.length - 1] === '') {
    output.pop()
  }

  return `${output.join('\n')}\n`
}

// Converts an ASS/SSA timestamp (h:mm:ss.cc) to the WebVTT form.
function assTimestamp(value: string): string | null {
  const parts = ASS_TIMESTAMP.exec(value.trim())

  if (!parts) {
    return null
  }

  const [, hours, minutes, seconds, fraction] = parts

  return formatTimestamp(Number(hours), Number(minutes), Number(seconds), Number(fraction.padEnd(3, '0')))
}

/**
 * Converts ASS/SSA to a text-only WebVTT. Positioning, styling and drawing
 * commands are dropped: the FFmpeg phase burns those in properly, and a
 * half-rendered override tag on screen is worse than plain text.
 */
export function assToVtt(input: string): string {
  const lines = normalize(input).split('\n')
  const output: string[] = ['WEBVTT', '']

  let inEvents = false
  let fields: string[] = []

  for (const line of lines) {
    const trimmed = line.trim()

    if (/^\[.*\]$/.test(trimmed)) {
      inEvents = /^\[events\]$/i.test(trimmed)
      continue
    }

    if (!inEvents) {
      continue
    }

    if (/^format\s*:/i.test(trimmed)) {
      fields = trimmed
        .slice(trimmed.indexOf(':') + 1)
        .split(',')
        .map((field) => field.trim().toLowerCase())
      continue
    }

    if (!/^dialogue\s*:/i.test(trimmed)) {
      continue
    }

    const startIndex = fields.indexOf('start') === -1 ? 1 : fields.indexOf('start')
    const endIndex = fields.indexOf('end') === -1 ? 2 : fields.indexOf('end')
    const textIndex = fields.indexOf('text') === -1 ? 9 : fields.indexOf('text')

    /*
      Only the fields before Text are comma separated; Text itself may contain
      commas, so the split is limited to the number of leading fields.
    */
    const body = trimmed.slice(trimmed.indexOf(':') + 1)
    const columns = body.split(',')
    const leading = columns.slice(0, textIndex)
    const text = columns.slice(textIndex).join(',')

    const start = assTimestamp(leading[startIndex] ?? '')
    const end = assTimestamp(leading[endIndex] ?? '')

    if (!start || !end) {
      continue
    }

    const cue = text
      .replace(/\{[^}]*\}/g, '')
      .replace(/\\[Nn]/g, '\n')
      .replace(/\\h/g, ' ')
      .trim()

    if (!cue) {
      continue
    }

    output.push(`${start} --> ${end}`, cue, '')
  }

  while (output.length && output[output.length - 1] === '') {
    output.pop()
  }

  return `${output.join('\n')}\n`
}

// Picks the converter from the file extension.
export function subtitleTextToVtt(text: string, extension: string): string {
  const normalized = extension.replace(/^\./, '').toLowerCase()

  return normalized === 'ass' || normalized === 'ssa' ? assToVtt(text) : srtToVtt(text)
}

/**
 * Reads a subtitle file from disk and returns it as WebVTT. The caller is
 * responsible for proving the path is a sibling of the video it belongs to.
 */
export async function subtitleFileToVtt(absolutePath: string): Promise<string> {
  const stat = await fs.promises.stat(absolutePath)

  if (stat.size > MAX_SUBTITLE_BYTES) {
    throw new Error('Subtitle file is too large to convert')
  }

  const text = await fs.promises.readFile(absolutePath, 'utf8')

  return subtitleTextToVtt(text, path.extname(absolutePath))
}
