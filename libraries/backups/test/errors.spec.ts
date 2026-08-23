import {
  test,
  expect,
  describe,
} from '@jest/globals'

import {
  BackupsError,
  ManifestFormatError,
  ManifestTruncatedError,
} from '../src'

// Every Secure Backups error class must behave like a regular Error so consumers
// can use `instanceof`, surface .name in logs, and serialize through JSON.
const cases = [
  { ctor: ManifestFormatError, name: 'ManifestFormatError' },
  { ctor: ManifestTruncatedError, name: 'ManifestTruncatedError' },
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
    expect(new ManifestFormatError('x')).not.toBeInstanceOf(ManifestTruncatedError)
    expect(new ManifestTruncatedError('x')).not.toBeInstanceOf(ManifestFormatError)
  })
})
