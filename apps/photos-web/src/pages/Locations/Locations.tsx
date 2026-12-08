import AppPage from '@cardinalapps/ui/src/components/features/AppBase/AppPage'
import { NetworkError } from '@cardinalapps/ui/src/components/layout/AccessError/AccessError'

import { useAppSelector } from '@cardinalapps/ui/src/hooks/useAppSelector'
import { settingsSelectors } from '@cardinalapps/ui/src/store/slices/settings'
import { PAGE_LAYOUT } from '@cardinalapps/ui/src/store/slices/layout/constants'
import { useGetPhotoCoordinatesQuery } from '@cardinalapps/ui/src/store/apis/photos'

import LocationsMap from './LocationsMap'

import i18n from './i18n.json'
import './styles.css'

function LocationsPage() {
  const { lang } = useAppSelector(settingsSelectors.current)
  const { data, isLoading, error } = useGetPhotoCoordinatesQuery()

  return (
    <AppPage
      className="locations-page"
      layout={PAGE_LAYOUT.full}
      pageTitle={i18n['title'][lang]}
      capabilities={['Photos.Read']}
      networkError={error as NetworkError}
      loading={isLoading}
      restoreScrollPoint={false}
    >
      <div className="locations" data-testid="locations-page">
        <LocationsMap coordinates={data} isLoading={isLoading} />
      </div>
    </AppPage>
  )
}

export default LocationsPage
