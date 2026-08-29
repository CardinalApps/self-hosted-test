import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'

import type { MediaServerClient } from './http/client'

import { getServerStatus, getServerStatusDescription } from './tools/getServerStatus'
import { whoami, whoamiDescription } from './tools/whoami'

import pkgJson from '../package.json'

/**
 * Tool names are chosen for the model, not lifted from the OpenAPI operationIds
 * — those are not unique across the Media Server API.
 */
export function createServer(client: MediaServerClient): McpServer {
  const server = new McpServer(
    { name: 'cardinal-media-server', version: pkgJson.version },
    { capabilities: { tools: {} } },
  )

  server.registerTool(
    'whoami',
    { title: 'Who am I', description: whoamiDescription, inputSchema: {} },
    () => whoami(client),
  )

  server.registerTool(
    'get_server_status',
    { title: 'Get server status', description: getServerStatusDescription, inputSchema: {} },
    () => getServerStatus(client),
  )

  return server
}
