import {
  test,
  expect,
  describe,
} from '@jest/globals'

import {
  BackupsError,
  ChunkAuthenticationError,
  CiphertextTruncatedError,
  KeyUnwrapError,
  ManifestFormatError,
  ManifestTruncatedError,
  RecoveryKitFormatError,
} from '../src'

// Every Secure Backups error class must behave like a regular Error so consumers
// can use `instanceof`, surface .name in logs, and serialize through JSON.
const cases = [
  { ctor: ManifestFormatError, name: 'ManifestFormatError' },
  { ctor: ManifestTruncatedError, name: 'ManifestTruncatedError' },
  { ctor: KeyUnwrapError, name: 'KeyUnwrapError' },
  { ctor: ChunkAuthenticationError, name: 'ChunkAuthenticationError' },
  { ctor: CiphertextTruncatedError, name: 'CiphertextTruncatedError' },
  { ctor: RecoveryKitFormatError, name: 'RecoveryKitFormatError' },
] as const

describe.each(cases)('$name', ({ ctor, name }) => {
  test('is an instance of Error and of BackupsError', () => {
    const err = new ctor('boom')
    expect(err).toBeInstanceOf(Error)
    expect(err).toBeInstanceOf(BackupsError)
    expect(err).toBeInstanceOf(ctor)
  })

  test('exposes its class name on .name', () => {
    const err = new ctor('boom')
    expect(err.name).toBe(name)
  })

  test('serializes .message cleanly through JSON.stringify', () => {
    const err = new ctor('something went wrong')
    expect(JSON.parse(JSON.stringify(err.message))).toBe('something went wrong')
  })

  test('supports an optional cause', () => {
    const cause = new Error('root')
    const err = new ctor('wrapper', { cause })
    expect(err.message).toBe('wrapper')
    // `cause` is part of the standard Error interface since ES2022.
    expect((err as Error & { cause?: unknown }).cause).toBe(cause)
  })
})

describe('BackupsError', () => {
  test('subclasses do not cross-match each other', () => {
    for (const { ctor } of cases) {
      for (const other of cases) {
        if (other.ctor === ctor) continue
        expect(new ctor('x')).not.toBeInstanceOf(other.ctor)
      }
    }
  })

  // A tampered chunk and a short stream mean different things to a restore job, so the two
  // ciphertext errors must never be confused for one another.
  test('the two ciphertext failures are distinct classes', () => {
    expect(new ChunkAuthenticationError('x')).not.toBeInstanceOf(CiphertextTruncatedError)
    expect(new CiphertextTruncatedError('x')).not.toBeInstanceOf(ChunkAuthenticationError)
  })
})
