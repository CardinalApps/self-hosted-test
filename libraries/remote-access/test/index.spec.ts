import {
  test,
  expect,
  describe,
} from '@jest/globals'

import * as RemoteAccess from '../src'

// Surface check: barrel must export everything callers depend on.
describe('@cardinalapps/remote-access barrel exports', () => {
  test('exposes every required named export and none is undefined', () => {
    const expected = [
      // Constants
      'HEADERS',
      'MESSAGE_TYPES',
      'DEFAULT_MEDIA_SERVER_PORT',
      'WSS_PATH',
      'WSS_CLOSE_SUPERSEDED',
      'WSS_CLOSE_FORBIDDEN',
      'WSS_CLOSE_PING_TIMEOUT',
      'WSS_CLOSE_NOT_APPROVED',
      'WSS_CLOSE_BANNED',
      'PROBE_TIMESTAMP_SKEW_SECONDS',
      'PROTOCOL_VERSION',

      // Connection resolution
      'negotiateConnection',
      'resolveConnection',
      'shouldRetryDirect',
      'DIRECT_PROBE_PATH',
      'DEFAULT_CANDIDATE_TIMEOUT_MS',
      'DEFAULT_DIRECT_RETRY_INTERVAL_MS',

      // Errors
      'ServerOfflineError',
      'ServerNotFoundError',
      'MatchmakerUnavailableError',
      'QuotaExceededError',
      'RelayLimitError',
      'InvalidProbeSignatureError',
      'RelayAbortedError',
    ]

    for (const name of expected) {
      expect((RemoteAccess as Record<string, unknown>)[name]).toBeDefined()
    }
  })
})
