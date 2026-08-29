import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'

import type { components } from '../generated/mediaApi'
import type { MediaServerClient } from '../http/client'

import { jsonResult, toToolError } from './result'

export const WHOAMI_PATH = '/api/v1/users/current'

export const whoamiDescription =
  'Identify the user account the configured access token belongs to, including the roles ' +
  'that decide what the other tools are allowed to do. Use this to answer "who am I" and ' +
  'to check whether the connection is authenticated.'

type CurrentUser = components['schemas']['GetUserResponse']

export async function whoami(client: MediaServerClient): Promise<CallToolResult> {
  try {
    const response = await client.get<CurrentUser>(WHOAMI_PATH)
    const user = (response?.localUser ?? {}) as Record<string, unknown>

    return jsonResult({
      userId: user.userId ?? null,
      username: user.username ?? null,
      designation: user.designation ?? null,
      role: user.role ?? null,
      roles: user.roles ?? [],
      createdAt: user.createdAt ?? null,
      cloudLinked: Boolean(user.cardinalId),
    })
  } catch (error) {
    return toToolError(error)
  }
}
