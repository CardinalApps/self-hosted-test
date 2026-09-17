export type ByteRange = {
  start: number,
  end: number,
}

export type ParsedRange = ByteRange | null | 'unsatisfiable'

/**
 * Parses a single-range HTTP `Range` header against a known resource size, per
 * RFC 9110 section 14.1.1 (Range Requests).
 *
 * Returns `null` when the header is absent or is not a byte range this server
 * handles (a syntactically invalid header, or a multi-range request), in which
 * case the caller must ignore it and serve the whole resource. Returns
 * `'unsatisfiable'` when the range is well formed but cannot be served, which
 * the caller answers with 416 and an unsatisfiable `Content-Range`.
 */
export function parseRange(header: string | undefined | null, size: number): ParsedRange {
  if (!header || !Number.isFinite(size) || size < 0) {
    return null
  }

  const match = /^\s*bytes\s*=\s*(.+)$/i.exec(header)

  if (!match) {
    return null
  }

  const specs = match[1].split(',')

  // Multi-range responses need multipart/byteranges, which no player asks for here
  if (specs.length !== 1) {
    return null
  }

  const spec = specs[0].trim()
  const parts = /^(\d*)-(\d*)$/.exec(spec)

  if (!parts) {
    return null
  }

  const [, rawStart, rawEnd] = parts

  // bytes=-N: the last N bytes, which is how browsers find a trailing moov
  if (rawStart === '') {
    if (rawEnd === '') {
      return null
    }

    const suffixLength = Number(rawEnd)

    if (suffixLength === 0) {
      return 'unsatisfiable'
    }

    if (size === 0) {
      return 'unsatisfiable'
    }

    return {
      start: Math.max(0, size - suffixLength),
      end: size - 1,
    }
  }

  const start = Number(rawStart)

  if (start >= size) {
    return 'unsatisfiable'
  }

  const end = rawEnd === '' ? size - 1 : Math.min(Number(rawEnd), size - 1)

  if (end < start) {
    return 'unsatisfiable'
  }

  return { start, end }
}

// The number of bytes a parsed range covers, inclusive of both ends.
export function rangeLength(range: ByteRange): number {
  return range.end - range.start + 1
}
