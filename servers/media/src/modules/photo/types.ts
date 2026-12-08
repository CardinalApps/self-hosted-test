export type HeicToJpgWorkerInput = {
  absoluteFilePath: string,
}

/**
 * One geotagged photo, reduced to what a map pin needs. A tuple rather than an
 * object because a whole library of these travels in a single response.
 */
export type PhotoCoordinate = [id: number, photoId: string, latitude: number, longitude: number]

export type PhotoThumbnailSizes = 'small_nocrop' | 'medium_nocrop'
export type PhotoThumbnailDimensions = {
  [key in PhotoThumbnailSizes]: [width: number | null]
}
