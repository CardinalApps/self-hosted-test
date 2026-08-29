import { describe, expect, it } from '@jest/globals'

import { MediaServerError, describeHttpFailure, describeTransportFailure } from '../../src/http/errors'

const BASE_URL = 'http://localhost:3080'

describe('describeHttpFailure', () => {
  it('tells the caller a rejected token must be reissued', () => {
    const error = describeHttpFailure({
      baseUrl: BASE_URL,
      path: '/api/v1/users/current',
      status: 401,
      body: { code: 'pat_invalid' },
    })

    expect(error).toBeInstanceOf(MediaServerError)
    expect(error.kind).toBe('unauthorized')
    expect(error.status).toBe(401)
    expect(error.message).toMatch(/revoked.*expired.*unknown/i)
    expect(error.message).toMatch(/Admin app/)
    expect(error.message).toMatch(/pat_invalid/)
  })

  it('treats any 401 as a token problem even without a code', () => {
    const error = describeHttpFailure({
      baseUrl: BASE_URL,
      path: '/api/v1/users/current',
      status: 401,
      body: undefined,
    })

    expect(error.kind).toBe('unauthorized')
    expect(error.message).toMatch(/Admin app/)
  })

  it('explains the capability model on a 403', () => {
    const error = describeHttpFailure({
      baseUrl: BASE_URL,
      path: '/api/v1/users/current',
      status: 403,
      body: { message: 'Forbidden' },
    })

    expect(error.kind).toBe('forbidden')
    expect(error.status).toBe(403)
    expect(error.message).toMatch(/capabilit/i)
    expect(error.message).toMatch(/role/i)
    expect(error.message).toMatch(/\/api\/v1\/users\/current/)
  })

  it('never suggests reissuing the token on a 403', () => {
    const error = describeHttpFailure({
      baseUrl: BASE_URL,
      path: '/api/v1/users/current',
      status: 403,
      body: undefined,
    })

    expect(error.message).not.toMatch(/expired/i)
  })

  it('reports other statuses with the server message', () => {
    const error = describeHttpFailure({
      baseUrl: BASE_URL,
      path: '/api/v1/updates',
      status: 503,
      body: { message: 'Cannot reach the update feed' },
    })

    expect(error.kind).toBe('http')
    expect(error.status).toBe(503)
    expect(error.message).toMatch(/503/)
    expect(error.message).toMatch(/Cannot reach the update feed/)
  })

  it('handles a non-JSON body', () => {
    const error = describeHttpFailure({
      baseUrl: BASE_URL,
      path: '/api/v1/updates',
      status: 500,
      body: '<html>Internal Server Error</html>',
    })

    expect(error.kind).toBe('http')
    expect(error.message).toMatch(/500/)
  })
})

describe('describeTransportFailure', () => {
  it('names the URL that could not be reached', () => {
    const error = describeTransportFailure({
      baseUrl: BASE_URL,
      cause: Object.assign(new Error('fetch failed'), { code: 'ECONNREFUSED' }),
    })

    expect(error.kind).toBe('unreachable')
    expect(error.message).toMatch(/unreachable at http:\/\/localhost:3080/)
  })

  it('includes the underlying reason', () => {
    const error = describeTransportFailure({
      baseUrl: BASE_URL,
      cause: new Error('getaddrinfo ENOTFOUND media.example.com'),
    })

    expect(error.message).toMatch(/ENOTFOUND/)
  })

  // This is the exact shape Node's fetch throws on a refused connection: the
  // useful text is two levels down, behind an AggregateError with no message.
  it('digs the real reason out of a fetch AggregateError chain', () => {
    const refused = Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:3381'), {
      code: 'ECONNREFUSED',
    })
    const cause = Object.assign(new TypeError('fetch failed'), {
      cause: new AggregateError([refused], ''),
    })

    const error = describeTransportFailure({ baseUrl: BASE_URL, cause })

    expect(error.message).toMatch(/ECONNREFUSED/)
    expect(error.message).not.toMatch(/\(\)/)
  })

  it('never renders an empty reason', () => {
    const error = describeTransportFailure({ baseUrl: BASE_URL, cause: new Error('') })

    expect(error.message).not.toMatch(/\(\)/)
    expect(error.message).toMatch(/unreachable at/)
  })
})
