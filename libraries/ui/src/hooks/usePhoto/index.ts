import { useEffect, useState } from 'react'
import { useSelector } from 'react-redux'

import mediaServerAPI from '../../lib/mediaServer/mediaServerAPI'
import queryParams from '../../lib/net/queryParams'

import { settingsSelectors } from '../../store/slices/settings'
import { useRevokeObjectUrls } from '../useRevokeObjectUrls'

import i18n from './i18n'

type ImageObject = {
  [k: string]: string | boolean | Record<string, unknown>
}

/**
 * Loads a photo and its metadata from the server. This requires two requests to
 * the Media Server, one for the photo binary, and one for the metadata.
 */
export default function usePhoto(photoId?) {
  const { lang } = useSelector(settingsSelectors.current)
  const [photoObj, setPhotoObj] = useState<Record<string, unknown>>()
  const [photoLoading, setPhotoLoading] = useState(false)
  const [photoError, setPhotoError] = useState<{ label: string, message: string }>()

  /**
   * Related code: the digestPhoto() function in the PhotoViewer
   */
  const loadPhoto = async (photoId) => {
    const imageObject: ImageObject = {
      photo: '',
      photoObj: '',
      metadata: '',
      convertedFrom: '',
      convertedTo: '',
    }
    let error: { label: string, message: string } = null

    await Promise.all([
      // Load the image binary
      mediaServerAPI<{
        blobUrl: string,
        response: { headers: Headers },
      }>(`/photo/${photoId}/blob`, 'GET', { blob: true })
        .then(({ blobUrl, response }) => {
          imageObject.src = blobUrl
          imageObject.convertedFrom = response.headers.get('Cardinal-Converted-Photo-From')
          imageObject.convertedTo = response.headers.get('Cardinal-Converted-Photo-To')
        })
        .catch((loadError) => {
          error = {
            label: i18n['load-error'][lang as string],
            message: loadError?.message,
          }
        }),
      // Load the image metadata
      mediaServerAPI(queryParams(`/photo/${photoId}`, { metadata: true, file: true, photoAlbumEntries: true }))
        .then((data) => {
          imageObject.entity = data as Record<string, unknown>
        })
        .catch((metadataError) => {
          console.error(metadataError?.message)
        }),
    ])

    return { imageObject, error }
  }

  /**
   * The caller owns the returned photo's blob URL.
   */
  const fetchPhoto = async (photoId) => {
    setPhotoLoading(true)
    const { imageObject, error } = await loadPhoto(photoId)
    setPhotoError(error)
    setPhotoLoading(false)
    return imageObject
  }

  useEffect(() => {
    if (!photoId) {
      return
    }

    let stale = false

    setPhotoLoading(true)
    loadPhoto(photoId)
      .then(({ imageObject, error }) => {
        if (stale) {
          if (imageObject.src) {
            URL.revokeObjectURL(imageObject.src as string)
          }
          return
        }

        setPhotoError(error)
        setPhotoObj(imageObject)
        setPhotoLoading(false)
      })

    return () => {
      stale = true
    }
  }, [photoId])

  useRevokeObjectUrls([photoObj?.src as string])

  return { photoLoading, photoError, photoObj, fetchPhoto }
}
