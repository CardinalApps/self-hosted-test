import type { components } from '../generated/mediaApi'

export const RATINGS_PATH = '/api/v1/ratings'

export type RatingMediaType = components['schemas']['SetRatingDto']['mediaType']

export const RATING_MEDIA_TYPES = ['music_track'] as const

/** A rating of exactly this value is what the apps show as a favorite. */
export const FAVORITE_RATING = 1

export const RATING_SCALE_NOTE =
  'Ratings are a fraction from 0 to 1, not a star count: 0.5 is half, and exactly 1 marks ' +
  'the item as a favorite. Convert a star count before calling — 4 of 5 stars is 0.8.'

export function ratingRangeError(rating: number): string | undefined {
  if (!Number.isFinite(rating) || rating < 0 || rating > 1) {
    return `A rating must be a number between 0 and 1, but ${rating} was given. ${RATING_SCALE_NOTE}`
  }
  return undefined
}

export function mediaIdError(mediaId: string): string | undefined {
  if (!mediaId.trim()) {
    return 'A media id is required. Find one on the track before rating it.'
  }
  return undefined
}
