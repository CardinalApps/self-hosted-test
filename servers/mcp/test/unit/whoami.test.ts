import { describe, expect, it } from '@jest/globals'

import { createMediaServerClient } from '../../src/http/client'
import { whoami } from '../../src/tools/whoami'
import { CONFIG, stubFetch } from '../helpers/stubFetch'

const CURRENT_USER = '/api/v1/users/current'

function runWhoami(route: Parameters<typeof stubFetch>[0]) {
  return whoami(createMediaServerClient(CONFIG, stubFetch(route)))
}

function textOf(result: { content: Array<{ type: string, text?: string }> }) {
  return result.content.map((part) => part.text ?? '').join('\n')
}

describe('whoami', () => {
  it('reports the identity and roles of the token owner', async () => {
    const result = await runWhoami({
      [CURRENT_USER]: {
        body: {
          localUser: {
            userId: 'user-1',
            username: 'brian',
            role: 'administrator',
            roles: ['administrator'],
            designation: 'standard',
            createdAt: '2026-01-01T00:00:00.000Z',
            cardinalId: null,
          },
        },
      },
    })

    expect(result.isError).toBeFalsy()

    const payload = JSON.parse(textOf(result))
    expect(payload).toMatchObject({
      userId: 'user-1',
      username: 'brian',
      role: 'administrator',
      roles: ['administrator'],
      designation: 'standard',
      cloudLinked: false,
    })
  })

  it('flags an account linked to a cloud account', async () => {
    const result = await runWhoami({
      [CURRENT_USER]: {
        body: { localUser: { userId: 'user-1', cardinalId: 'cloud-9' } },
      },
    })

    expect(JSON.parse(textOf(result)).cloudLinked).toBe(true)
  })

  it('does not echo the cached cloud user blob', async () => {
    const result = await runWhoami({
      [CURRENT_USER]: {
        body: {
          localUser: {
            userId: 'user-1',
            cardinalId: 'cloud-9',
            cachedCloudUser: { email: 'someone@example.com' },
          },
        },
      },
    })

    expect(textOf(result)).not.toMatch(/someone@example.com/)
  })

  it('returns a tool error telling the user to reissue a rejected token', async () => {
    const result = await runWhoami({
      [CURRENT_USER]: { status: 401, body: { code: 'pat_invalid' } },
    })

    expect(result.isError).toBe(true)
    expect(textOf(result)).toMatch(/Admin app/)
    expect(textOf(result)).toMatch(/revoked/i)
  })

  it('returns a tool error explaining capabilities on a 403', async () => {
    const result = await runWhoami({
      [CURRENT_USER]: { status: 403, body: { message: 'Forbidden resource', statusCode: 403 } },
    })

    expect(result.isError).toBe(true)
    expect(textOf(result)).toMatch(/capabilit/i)
  })

  it('returns a tool error when the server is unreachable', async () => {
    const result = await runWhoami({
      [CURRENT_USER]: { throws: new Error('fetch failed') },
    })

    expect(result.isError).toBe(true)
    expect(textOf(result)).toMatch(/unreachable at http:\/\/localhost:3380/)
  })
})
