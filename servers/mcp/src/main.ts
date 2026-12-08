import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'

import { ConfigError, parseConfig } from './config'
import { createMediaServerClient } from './http/client'
import { createServer } from './server'

// stdout carries the JSON-RPC stream. Every diagnostic goes to stderr or it
// corrupts the protocol.
function fail(message: string): never {
  console.error(message)
  process.exit(1)
}

async function main() {
  let config

  try {
    config = parseConfig({ argv: process.argv.slice(2), env: process.env })
  } catch (error) {
    if (error instanceof ConfigError) fail(error.message)
    throw error
  }

  const client = createMediaServerClient(config)
  const server = createServer(client)

  await server.connect(new StdioServerTransport())
  console.error(`Cardinal MCP server ready, talking to ${config.baseUrl}`)
}

main().catch((error) => {
  fail(`Cardinal MCP server failed to start: ${error instanceof Error ? error.message : String(error)}`)
})
