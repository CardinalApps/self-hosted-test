import { execFile } from 'node:child_process'
import path from 'node:path'
import { promisify } from 'node:util'

import { afterAll, beforeAll, describe, expect, it } from '@jest/globals'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport, getDefaultEnvironment } from '@modelcontextprotocol/sdk/client/stdio.js'

import {
  GOOD_TOKEN,
  LOCAL_USER,
  findClosedPort,
  startFixtureServer,
  type FixtureServer,
} from '../helpers/fixtureServer'

const execFileAsync = promisify(execFile)
const PACKAGE_ROOT = path.resolve(__dirname, '../..')

let fixture: FixtureServer

async function connect(token: string) {
  const client = new Client({ name: 'integration-test', version: '0.0.0' })

  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [path.join(PACKAGE_ROOT, 'index.js')],
    cwd: PACKAGE_ROOT,
    env: {
      ...getDefaultEnvironment(),
      CARDINAL_MCP_URL: fixture.baseUrl,
      CARDINAL_MCP_TOKEN: token,
    },
    stderr: 'ignore',
  })

  await client.connect(transport)
  return client
}

function payloadOf(result: unknown) {
  const content = (result as { content: Array<{ text?: string }> }).content
  return JSON.parse(content.map((part) => part.text ?? '').join('\n'))
}

function textOf(result: unknown) {
  const content = (result as { content: Array<{ text?: string }> }).content
  return content.map((part) => part.text ?? '').join('\n')
}

beforeAll(async () => {
  await execFileAsync('node', [path.join(PACKAGE_ROOT, '../../node_modules/typescript/bin/tsc')], {
    cwd: PACKAGE_ROOT,
  })
  fixture = await startFixtureServer()
}, 120_000)

afterAll(async () => {
  await fixture?.close()
})

describe('stdio MCP server', () => {
  it('advertises exactly the two implemented tools', async () => {
    const client = await connect(GOOD_TOKEN)

    try {
      const { tools } = await client.listTools()
      expect(tools.map((tool) => tool.name).sort()).toEqual(['get_server_status', 'whoami'])
      expect(tools.every((tool) => tool.description)).toBe(true)
    } finally {
      await client.close()
    }
  })

  it('answers whoami with the token owner', async () => {
    const client = await connect(GOOD_TOKEN)

    try {
      const result = await client.callTool({ name: 'whoami', arguments: {} })
      expect(result.isError).toBeFalsy()
      expect(payloadOf(result)).toMatchObject({
        userId: LOCAL_USER.userId,
        username: LOCAL_USER.username,
        roles: LOCAL_USER.roles,
        cloudLinked: false,
      })
    } finally {
      await client.close()
    }
  })

  it('answers get_server_status with the full fan-out', async () => {
    const client = await connect(GOOD_TOKEN)

    try {
      const result = await client.callTool({ name: 'get_server_status', arguments: {} })
      expect(result.isError).toBeFalsy()

      const payload = payloadOf(result)
      expect(payload.reachable).toBe(true)
      expect(payload.tokenAccepted).toBe(true)
      expect(payload.endpoints.health).toEqual({ state: 'normal' })
      expect(payload.endpoints.instance).toMatchObject({ serverName: 'Integration' })
      expect(payload.endpoints.versions).toMatchObject({ cardinal_media_server: '9.9.9' })
      expect(payload.endpoints.releaseChannels).toEqual({ current: 'development' })
      // A development-channel server has nothing to compare against.
      expect(payload.endpoints.updates.error).toMatch(/503/)
    } finally {
      await client.close()
    }
  })

  it('fails whoami with reissue guidance when the token is rejected', async () => {
    const client = await connect('cardinal_pat_revoked')

    try {
      const result = await client.callTool({ name: 'whoami', arguments: {} })
      expect(result.isError).toBe(true)
      expect(textOf(result)).toMatch(/Admin app/)
      expect(textOf(result)).toMatch(/pat_invalid/)
    } finally {
      await client.close()
    }
  })

  // A rejected token makes every route answer 401, so reaching the public ones
  // means retrying with no Authorization header.
  it('still returns the unauthenticated status subset when the token is rejected', async () => {
    const client = await connect('cardinal_pat_revoked')

    try {
      const result = await client.callTool({ name: 'get_server_status', arguments: {} })
      expect(result.isError).toBeFalsy()

      const payload = payloadOf(result)
      expect(payload.reachable).toBe(true)
      expect(payload.tokenAccepted).toBe(false)
      expect(payload.endpoints.health).toEqual({ state: 'normal' })
      expect(payload.endpoints.instance).toMatchObject({ serverName: 'Integration' })
      expect(payload.endpoints.releaseChannels).toEqual({ current: 'development' })
      expect(payload.endpoints.versions.error).toMatch(/Admin app/)
      expect(payload.notes).toHaveLength(1)
      expect(payload.notes[0]).toMatch(/reachable/i)
    } finally {
      await client.close()
    }
  })

  it('reports an unreachable server with the underlying reason', async () => {
    const closedPort = await findClosedPort()
    const client = new Client({ name: 'integration-test', version: '0.0.0' })
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [path.join(PACKAGE_ROOT, 'index.js')],
      cwd: PACKAGE_ROOT,
      env: {
        ...getDefaultEnvironment(),
        CARDINAL_MCP_URL: `http://127.0.0.1:${closedPort}`,
        CARDINAL_MCP_TOKEN: GOOD_TOKEN,
      },
      stderr: 'ignore',
    })
    await client.connect(transport)

    try {
      const result = await client.callTool({ name: 'get_server_status', arguments: {} })
      expect(result.isError).toBe(true)
      expect(textOf(result)).toMatch(new RegExp(`unreachable at http://127\\.0\\.0\\.1:${closedPort}`))
      expect(textOf(result)).toMatch(/ECONNREFUSED/)
    } finally {
      await client.close()
    }
  })
})
