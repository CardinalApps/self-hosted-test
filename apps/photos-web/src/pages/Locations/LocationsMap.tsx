import { useMemo, useState } from 'react'

import Map from '@cardinalapps/ui/src/components/features/Map'
import type { MapMarker } from '@cardinalapps/ui/src/components/features/Map'
import Button from '@cardinalapps/ui/src/components/interaction/Button'
import Icon from '@cardinalapps/ui/src/components/typography/Icon'
import Loading from '@cardinalapps/ui/src/components/layout/Loading'

import { useAppSelector } from '@cardinalapps/ui/src/hooks/useAppSelector'
import { settingsSelectors } from '@cardinalapps/ui/src/store/slices/settings'
import type { PhotoCoordinate } from '@cardinalapps/ui/src/store/apis/photos'

import NoContentMessage from '../../components/NoContentMessage'

import i18n from './i18n.json'

import { MEDIA_SERVER_HOST } from '../../env'

type LocationsMapProps = {
  coordinates?: PhotoCoordinate[],
  isLoading: boolean,
}

function LocationsMap({ coordinates, isLoading }: LocationsMapProps) {
  const { lang } = useAppSelector(settingsSelectors.current)
  const [selectedPhotoId, setSelectedPhotoId] = useState<string | null>(null)

  const markers = useMemo<MapMarker<PhotoCoordinate>[]>(() => {
    return (coordinates ?? []).map((coordinate) => ({
      id: coordinate[1],
      position: [coordinate[2], coordinate[3]],
      data: coordinate,
    }))
  }, [coordinates])

  if (isLoading) {
    return (
      <div className="locations-state" data-testid="locations-loading">
        <Loading />
      </div>
    )
  }

  // A library where nothing carries GPS is an ordinary outcome, not a failure:
  // the map has nothing to frame, so it is replaced rather than left empty.
  if (!markers.length) {
    return (
      <section className="locations-state" data-testid="locations-empty">
        <NoContentMessage
          icon={<Icon fa="fas fa-map-marked-alt" />}
          title={i18n['no-locations-card-title'][lang]}
          button={
            <Button href={`${MEDIA_SERVER_HOST}/admin/indexing`} target="_blank" solid={true}>
              {i18n['no-locations-button'][lang]}
            </Button>
          }
        >
          <p>{i18n['no-locations-card-message'][lang]}</p>
        </NoContentMessage>
      </section>
    )
  }

  return (
    <div
      className="locations-map"
      data-testid="locations-map"
      data-selected-photo-id={selectedPhotoId ?? undefined}
    >
      <Map<PhotoCoordinate>
        markers={markers}
        cluster={true}
        fitToMarkers={true}
        // Nothing is wired to the search slot yet, and an input that swallows
        // what you type reads as broken. Place search turns it back on.
        showSearch={false}
        selectedMarkerId={selectedPhotoId}
        onMarkerSelect={(marker) => setSelectedPhotoId(marker ? String(marker.id) : null)}
        // Leaflet measures its container on mount, and the page transition is
        // still resizing it for the first few frames.
        renderDelay={400}
      />
    </div>
  )
}

export default LocationsMap
