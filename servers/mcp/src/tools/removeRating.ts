import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'

import type { MediaServerClient } from '../http/client'

import { RATINGS_PATH, mediaIdError, type RatingMediaType } from './rating'
import { errorResult, jsonResult, toToolError } from './result'

export const removeRatingDescription =
  'Delete the rating the user has given a track, leaving the track unrated. This does not ' +
  'set the rating to zero — a zero rating and no rating at all are different things. The ' +
  'call fails when the user has not rated that track.'

export interface RemoveRatingInput {
  mediaType: RatingMediaType
  mediaId: string
}

export async function removeRating(
  client: MediaServerClient,
  { mediaType, mediaId }: RemoveRatingInput,
): Promise<CallToolResult> {
  const invalid = mediaIdError(mediaId)
  if (invalid) return errorResult(invalid)

  try {
    await client.delete(`${RATINGS_PATH}/${encodeURIComponent(mediaType)}/${encodeURIComponent(mediaId)}`)

    return jsonResult({ removed: true, mediaType, mediaId })
  } catch (error) {
    return toToolError(error)
  }
}
