import { describe, expect, it } from '@jest/globals'

import { createMediaServerClient } from '../../src/http/client'
import { getRemoteAccessStatus } from '../../src/tools/getRemoteAccessStatus'
import { CONFIG, stubFetch } from '../helpers/stubFetch'

const CONNECT_STATUS = '/api/v1/connect/status'
const CONNECT_VANITY = '/api/v1/connect/vanity'
const PORT_MAPPER = '/api/v1/port-mapper/status'

const HEALTHY = {
  [CONNECT_STATUS]: { body: { enabled: true, state: 'connected', hostname: 'abc.cardinal.host' } },
  [CONNECT_VANITY]: { body: { labels: ['my-server'], primary: 'my-server', state: 'live' } },
  [PORT_MAPPER]: { body: { state: 'active', externalPort: 8443 } },
}

function run(routes: Parameters<typeof stubFetch>[0]) {
  return getRemoteAccessStatus(createMediaServerClient(CONFIG, stubFetch(routes)))
}

function payloadOf(result: { content: Array<{ type: string, text?: string }> }) {
  return JSON.parse(result.content.map((part) => part.text ?? '').join('\n'))
}

describe('getRemoteAccessStatus', () => {
  it('fans out over all three endpoints and merges them into one result', async () => {
    const result = await run(HEALTHY)

    expect(result.isError).toBeFalsy()

    const payload = payloadOf(result)
    expect(payload.connect).toMatchObject({ enabled: true, state: 'connected' })
    expect(payload.vanity).toMatchObject({ primary: 'my-server' })
    expect(payload.portMapper).toMatchObject({ state: 'active' })
  })

  it('degrades the vanity field when Remote Access is disabled, without failing the tool', async () => {
    const result = await run({
      ...HEALTHY,
      [CONNECT_VANITY]: { status: 400, body: { code: 'vanity_disabled' } },
    })

    expect(result.isError).toBeFalsy()

    const payload = payloadOf(result)
    expect(payload.connect).toMatchObject({ enabled: true })
    expect(payload.vanity.error).toMatch(/400/)
  })

  it('fails as a whole when the server cannot be reached at all', async () => {
    const unreachable = { throws: new Error('fetch failed') }
    const result = await run({
      [CONNECT_STATUS]: unreachable,
      [CONNECT_VANITY]: unreachable,
      [PORT_MAPPER]: unreachable,
    })

    expect(result.isError).toBe(true)
    expect(result.content[0].text).toMatch(/unreachable at http:\/\/localhost:3380/)
  })
})
