import AppPage from '@cardinalapps/ui/src/components/features/AppBase/AppPage'
import Button from '@cardinalapps/ui/src/components/interaction/Button'
import Icon from '@cardinalapps/ui/src/components/typography/Icon'

import { useAppSelector } from '@cardinalapps/ui/src/hooks/useAppSelector'
import { appSelectors } from '@cardinalapps/ui/src/store/slices/app'

import NoContentMessage from '../../components/NoContentMessage'

import { PAGE_LAYOUT } from '@cardinalapps/ui/src/store/slices/layout/constants'

import i18n from './i18n.json'
import './styles.css'

import { MEDIA_SERVER_HOST } from '../../env'

function PlaylistsPage() {
  const kioskMode = useAppSelector(appSelectors.kioskMode)
  return (
    <AppPage
      layout={PAGE_LAYOUT.fixed}
      pageTitle={i18n['title']['en']}
      capabilities={['CinemaPlaylists.Read']}
    >
      <section>
        <NoContentMessage
          showUnavailableMessage={true}
          icon={<Icon fa="fas fa-upload" />}
          title={i18n['no-playlists-card-title']['en']}
          // A kiosk has no admin to send anyone to
          button={kioskMode ? undefined : (
            <Button href={`${MEDIA_SERVER_HOST}/admin/media`} target="_blank" solid={true}>
              {i18n['no-playlists-button']['en']}
            </Button>
          )}
        >
          <p>{i18n['no-playlists-card-message']['en']}</p>
        </NoContentMessage>
      </section>
    </AppPage>
  )
}

export default PlaylistsPage
