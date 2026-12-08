import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'

import { MediaServerError } from '../http/errors'

export function jsonResult(payload: unknown): CallToolResult {
  return { content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }] }
}

export function errorResult(message: string): CallToolResult {
  return { content: [{ type: 'text', text: message }], isError: true }
}

/** Turns a thrown value into text a model can act on, never a stack trace. */
export function toToolError(error: unknown): CallToolResult {
  if (error instanceof MediaServerError) return errorResult(error.message)

  return errorResult(
    `The request to Cardinal Media Server failed: ${error instanceof Error ? error.message : String(error)}`,
  )
}
