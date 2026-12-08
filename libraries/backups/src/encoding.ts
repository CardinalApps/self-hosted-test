// Byte/text conversions shared by content IDs and the end-to-end crypto. Everything here is
// deliberately dependency-free and Node-builtin-free so the same code runs in the account portal.

const HEX_CHARS = /^[0-9a-fA-F]*$/
const BASE64_CHARS = /^[A-Za-z0-9+/]*={0,2}$/

// Chunked so a large array never blows the argument limit of String.fromCharCode.
const FROM_CHAR_CODE_BATCH = 0x8000

export function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  if (hex.length % 2 !== 0 || !HEX_CHARS.test(hex)) {
    throw new RangeError('hexToBytes: input is not an even-length hex string')
  }
  const out = new Uint8Array(hex.length / 2)
  for (let i = 0; i < out.length; i++) out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16)
  return out
}

export function bytesToHex(bytes: Uint8Array): string {
  let hex = ''
  for (let i = 0; i < bytes.length; i++) hex += bytes[i].toString(16).padStart(2, '0')
  return hex
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i += FROM_CHAR_CODE_BATCH) {
    binary += String.fromCharCode(...bytes.subarray(i, i + FROM_CHAR_CODE_BATCH))
  }
  return btoa(binary)
}

// Engines disagree about how forgiving `atob` is, so the alphabet is checked first and a rejection
// is always the same RangeError no matter which engine is running.
export function base64ToBytes(text: string): Uint8Array<ArrayBuffer> {
  if (typeof text !== 'string' || !BASE64_CHARS.test(text) || text.length % 4 !== 0) {
    throw new RangeError('base64ToBytes: input is not standard base64')
  }
  let binary: string
  try {
    binary = atob(text)
  } catch (err) {
    throw new RangeError('base64ToBytes: input is not standard base64', { cause: err })
  }
  const out = new Uint8Array(binary.length)
  for (let i = 0; i < out.length; i++) out[i] = binary.charCodeAt(i)
  return out
}

export function assertByteLength(value: Uint8Array, length: number, label: string): void {
  if (!(value instanceof Uint8Array) || value.length !== length) {
    throw new RangeError(`${label} must be ${length} bytes (got ${value?.length ?? 'non-Uint8Array'})`)
  }
}

// Copy any Uint8Array into a fresh ArrayBuffer-backed view so the result is BufferSource-compatible
// under TS 5.x's stricter typed-array generics.
export function toFreshBuffer(src: Uint8Array): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(src.length)
  out.set(src)
  return out
}
