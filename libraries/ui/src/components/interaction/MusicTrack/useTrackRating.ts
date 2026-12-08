import { useEffect, useState } from 'react'
import { useSelector } from 'react-redux'

import { settingsSelectors } from '../../../store/slices/settings'
import { useDeleteRatingMutation, useSetRatingMutation } from '../../../store/apis/ratings'

/**
 * The stars a 0-1 rating shows out of `maxRating`, rounded up to the nearest half so any rating
 * shows. A single star is full only at exactly 100%; anything less shows half of it.
 */
export const ratingStars = (rating: number | null, maxRating: number): number => {
  if (rating === null) {
    return 0
  }
  if (maxRating === 1) {
    return rating === 1 ? 1 : 0.5
  }
  return Math.ceil(rating * maxRating * 2) / 2
}

/**
 * The rating a press on `stars` sets: that many stars as a 0-1 value, or none when it is the
 * rating already held.
 */
export const ratingForStars = (stars: number, rating: number | null, maxRating: number): number | null => (
  rating !== null && stars === rating * maxRating ? null : stars / maxRating
)

export const starFill = (shown: number, star: number): 'full' | 'half' | 'empty' => {
  if (shown >= star) {
    return 'full'
  }
  return shown >= star - 0.5 ? 'half' : 'empty'
}

/**
 * A track's rating as the row shows it: set and cleared at once, rolled back if the server says no.
 * Also the rating settings: how many stars, and whether halves can be picked.
 */
export const useTrackRating = (musicTrackId: string | undefined, rating: number | null | undefined) => {
  const { max_rating: maxRatingSetting, enable_half_ratings: halfRatings } = useSelector(settingsSelectors.current)
  const maxRating = (maxRatingSetting as number) ?? 1
  const [localRating, setLocalRating] = useState<number | null>(rating ?? null)
  const [setRating] = useSetRatingMutation()
  const [deleteRating] = useDeleteRatingMutation()

  useEffect(() => {
    setLocalRating(rating ?? null)
  }, [rating])

  const change = async (newRating: number | null) => {
    if (!musicTrackId) {
      return
    }
    const previousRating = localRating
    setLocalRating(newRating)
    const { error } = newRating === null
      ? await deleteRating({ mediaType: 'music_track', mediaId: musicTrackId })
      : await setRating({ mediaType: 'music_track', mediaId: musicTrackId, rating: newRating })
    if (error) {
      setLocalRating(previousRating)
    }
  }

  return { rating: localRating, change, maxRating, halfRatings: !!halfRatings }
}
