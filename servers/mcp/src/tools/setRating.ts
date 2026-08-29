import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'

import type { components } from '../generated/mediaApi'
import type { MediaServerClient } from '../http/client'

import {
  FAVORITE_RATING,
  RATINGS_PATH,
  RATING_SCALE_NOTE,
  mediaIdError,
  ratingRangeError,
  type RatingMediaType,
} from './rating'
import { errorResult, jsonResult, toToolError } from './result'

export const setRatingDescription =
  'Rate a track for the user the access token belongs to. ' + RATING_SCALE_NOTE + ' ' +
  'Only music tracks can be rated. Setting a rating replaces whatever the user had ' +
  'rated that track before, and remove_rating undoes it.'

export interface SetRatingInput {
  mediaType: RatingMediaType
  mediaId: string
  rating: number
}

type Rating = components['schemas']['Rating']

export async function setRating(
  client: MediaServerClient,
  { mediaType, mediaId, rating }: SetRatingInput,
): Promise<CallToolResult> {
  const invalid = ratingRangeError(rating) ?? mediaIdError(mediaId)
  if (invalid) return errorResult(invalid)

  try {
    const saved = await client.put<Rating>(RATINGS_PATH, { mediaType, mediaId, rating })

    return jsonResult({
      ratingId: saved?.ratingId ?? null,
      mediaType: saved?.mediaType ?? mediaType,
      mediaId: saved?.mediaId ?? mediaId,
      rating: saved?.rating ?? rating,
      favorite: (saved?.rating ?? rating) === FAVORITE_RATING,
      updatedAt: saved?.updatedAt ?? null,
    })
  } catch (error) {
    return toToolError(error)
  }
}
