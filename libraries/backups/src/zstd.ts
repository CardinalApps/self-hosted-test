import { Decompress, ZstdErrorCode } from 'fzstd'

import { ManifestFormatError, ManifestTruncatedError } from './errors'
import type { ByteSource } from './types'

// The compression seam. Only manifests go through it today, so a later swap (e.g. to WebCrypto-era
// built-in zstd once browsers expose it) touches this file alone.
//
// Compression is deliberately Node-only: manifests are written by the Media Server and by nothing
// else. Decompression is pure JS so the account portal and the Backup Server share one code path
// with no WASM payload or init ceremony.

const EMPTY = new Uint8Array(0)

// Lines are compressed in whole batches, each becoming an independent zstd frame. Concatenated
// frames are a valid zstd stream, and batching keeps the ratio close to single-frame while never
// holding more than one batch in memory.
export async function *compressStream(source: ByteSource): AsyncGenerator<Uint8Array> {
  const zstdCompress = await loadNodeCompressor()

  for await (const chunk of source) {
    if (chunk.length === 0) continue
    yield await zstdCompress(chunk)
  }
}

export async function *decompressStream(source: ByteSource): AsyncGenerator<Uint8Array> {
  let pending: Uint8Array[] = []
  const decompressor = new Decompress((data) => {
    if (data.length > 0) pending.push(data)
  })

  const drain = function *(): Generator<Uint8Array> {
    if (pending.length === 0) return
    const ready = pending
    pending = []
    yield* ready
  }

  for await (const chunk of source) {
    if (chunk.length === 0) continue
    push(decompressor, chunk, false)
    yield* drain()
  }

  push(decompressor, EMPTY, true)
  yield* drain()
}

function push(decompressor: Decompress, chunk: Uint8Array, final: boolean): void {
  try {
    decompressor.push(chunk, final)
  } catch (err) {
    if ((err as { code?: number }).code === ZstdErrorCode.UnexpectedEOF) {
      throw new ManifestTruncatedError('compressed stream ended mid-frame', { cause: err })
    }
    throw new ManifestFormatError('compressed stream is not readable zstd data', { cause: err })
  }
}

type NodeCompressor = (chunk: Uint8Array) => Promise<Uint8Array>

let nodeCompressor: NodeCompressor | undefined

async function loadNodeCompressor(): Promise<NodeCompressor> {
  if (nodeCompressor) return nodeCompressor

  // Held in a variable so browser bundlers don't try to resolve a Node builtin they will never run.
  const specifier = 'node:zlib'
  const zlib = await import(/* webpackIgnore: true */ /* @vite-ignore */ specifier) as typeof import('node:zlib')
  if (typeof zlib.zstdCompress !== 'function') {
    throw new Error('zstd compression requires Node 22.15+ (node:zlib zstd support)')
  }

  nodeCompressor = (chunk) => new Promise((resolve, reject) => {
    zlib.zstdCompress(chunk, (err, out) => {
      if (err) reject(err)
      else resolve(new Uint8Array(out.buffer, out.byteOffset, out.byteLength))
    })
  })
  return nodeCompressor
}
