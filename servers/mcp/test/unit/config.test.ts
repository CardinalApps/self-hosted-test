import { describe, expect, it } from '@jest/globals'

import { ConfigError, parseConfig } from '../../src/config'

const TOKEN = 'cardinal_pat_abcdef0123456789'

describe('parseConfig', () => {
  it('reads the base URL and token from env vars', () => {
    const config = parseConfig({
      argv: [],
      env: { CARDINAL_MCP_URL: 'http://localhost:3080', CARDINAL_MCP_TOKEN: TOKEN },
    })

    expect(config).toEqual({ baseUrl: 'http://localhost:3080', token: TOKEN })
  })

  it('reads --url and --token as space-separated flags', () => {
    const config = parseConfig({
      argv: ['--url', 'http://localhost:3080', '--token', TOKEN],
      env: {},
    })

    expect(config).toEqual({ baseUrl: 'http://localhost:3080', token: TOKEN })
  })

  it('reads --url= and --token= as inline flags', () => {
    const config = parseConfig({
      argv: [`--url=http://localhost:3080`, `--token=${TOKEN}`],
      env: {},
    })

    expect(config).toEqual({ baseUrl: 'http://localhost:3080', token: TOKEN })
  })

  it('lets CLI flags win over env vars', () => {
    const config = parseConfig({
      argv: ['--url', 'http://flag.example:3080'],
      env: { CARDINAL_MCP_URL: 'http://env.example:3080', CARDINAL_MCP_TOKEN: TOKEN },
    })

    expect(config.baseUrl).toBe('http://flag.example:3080')
  })

  it('strips a trailing slash from the base URL', () => {
    const config = parseConfig({
      argv: [],
      env: { CARDINAL_MCP_URL: 'http://localhost:3080/', CARDINAL_MCP_TOKEN: TOKEN },
    })

    expect(config.baseUrl).toBe('http://localhost:3080')
  })

  it('throws when the URL is missing', () => {
    expect(() => parseConfig({ argv: [], env: { CARDINAL_MCP_TOKEN: TOKEN } }))
      .toThrow(ConfigError)
    expect(() => parseConfig({ argv: [], env: { CARDINAL_MCP_TOKEN: TOKEN } }))
      .toThrow(/CARDINAL_MCP_URL/)
  })

  it('throws when the token is missing', () => {
    expect(() => parseConfig({ argv: [], env: { CARDINAL_MCP_URL: 'http://localhost:3080' } }))
      .toThrow(/CARDINAL_MCP_TOKEN/)
  })

  it('throws when the URL is not a valid http(s) URL', () => {
    expect(() => parseConfig({
      argv: [],
      env: { CARDINAL_MCP_URL: 'localhost:3080', CARDINAL_MCP_TOKEN: TOKEN },
    })).toThrow(/http/)

    expect(() => parseConfig({
      argv: [],
      env: { CARDINAL_MCP_URL: 'ftp://localhost:3080', CARDINAL_MCP_TOKEN: TOKEN },
    })).toThrow(/http/)
  })

  it('throws when the token is not a personal access token', () => {
    expect(() => parseConfig({
      argv: [],
      env: { CARDINAL_MCP_URL: 'http://localhost:3080', CARDINAL_MCP_TOKEN: 'not-a-pat' },
    })).toThrow(/cardinal_pat_/)
  })

  it('throws when a flag is given without a value', () => {
    expect(() => parseConfig({ argv: ['--url'], env: { CARDINAL_MCP_TOKEN: TOKEN } }))
      .toThrow(/--url/)
  })

  it('keeps a base path on the URL', () => {
    const config = parseConfig({
      argv: [],
      env: { CARDINAL_MCP_URL: 'https://media.example.com/cardinal', CARDINAL_MCP_TOKEN: TOKEN },
    })

    expect(config.baseUrl).toBe('https://media.example.com/cardinal')
  })
})
