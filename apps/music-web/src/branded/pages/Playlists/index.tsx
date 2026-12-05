import { Button } from '@cardinalapps/branding/button'
import { EmptyState } from '@cardinalapps/ui/feedback/EmptyState'
import { PlaylistIcon } from '@cardinalapps/ui/shell/Glyphs'
import { Page } from '@cardinalapps/ui/shell/Page'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'

import strings from './i18n'

// The legacy route, reached by its address only: playlists are coming, and the website takes votes.
const Playlists = () => {
  const t = useStrings(strings)

  return (
    <Page title={t('playlists.title')} data-testid="playlists-page">
      <EmptyState
        icon={PlaylistIcon}
        title={t('playlists.soon.title')}
        data-testid="playlists-coming-soon"
        action={(
          <Button intent="secondary" nativeButton={false} render={<a href="https://cardinalapps.io" target="_blank" rel="noreferrer" />} data-testid="playlists-vote">
            {t('playlists.soon.vote')}
          </Button>
        )}
      >
        {t('playlists.soon.message')}
      </EmptyState>
    </Page>
  )
}

export default Playlists
