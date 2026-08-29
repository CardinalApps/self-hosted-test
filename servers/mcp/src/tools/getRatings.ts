import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'

import type { components } from '../generated/mediaApi'
import type { MediaServerClient } from '../http/client'

import { buildQuery } from './query'
import { jsonResult, toToolError } from './result'

export const getRatingsDescription =
  'Get the token owner\'s ratings. A rating is a float from 0 to 1, not a 1-5 star scale. ' +
  'Ratings currently only exist for music tracks. Pass favorites=true to get only the ratings ' +
  'the user marked as a favorite.'

export interface GetRatingsInput {
  favorites?: boolean
  type?: 'music_track'
  sort?: 'createdAt' | 'rating'
  take?: number
  skip?: number
  order?: 'ASC' | 'DESC'
}

type Rating = components['schemas']['Rating']
type RatingsResponse = [Rating[], number]

export async function getRatings(client: MediaServerClient, input: GetRatingsInput): Promise<CallToolResult> {
  const query = buildQuery({
    favorites: input.favorites,
    type: input.type,
    sort: input.sort,
    take: input.take,
    skip: input.skip,
    order: input.order,
  })

  try {
    const [ratings, total] = await client.get<RatingsResponse>(`/api/v1/ratings${query}`)
    return jsonResult({ ratings, total })
  } catch (error) {
    return toToolError(error)
  }
}
