import AppPage from '@cardinalapps/ui/src/components/features/AppBase/AppPage'
import Toolbar from '@cardinalapps/ui/src/components/interaction/Toolbar'
import { ToolbarItem } from '@cardinalapps/ui/src/components/interaction/Toolbar/types'
import ProceduralLayout from '@cardinalapps/ui/src/components/features/AppBase/layouts/Procedural'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'

import { PAGE_LAYOUT } from '@cardinalapps/ui/src/store/slices/layout/constants'
import { useGetCinemaCountsQuery } from '@cardinalapps/ui/src/store/apis/cinemaMovies'

import ContinueWatchingShelf from './shelves/ContinueWatchingShelf'
import RecentlyAddedMoviesShelf from './shelves/RecentlyAddedMoviesShelf'
import RecentlyAddedTvShelf from './shelves/RecentlyAddedTvShelf'
import WatchNowHero from './hero/WatchNowHero'

import i18n from './i18n.json'
import './styles.css'

const TOOLBAR_NAME = 'cinema-watch-now-toolbar'

function WatchNow() {
  const t = useStrings(i18n)
  const { data: counts, isSuccess } = useGetCinemaCountsQuery()
  const hasContent = !!(counts && (counts.movies || counts.episodes || counts.unsorted))

  return (
    <AppPage
      layout={PAGE_LAYOUT.procedural}
      fullBleed={true}
      pageTitle={t('title')}
      restoreScrollPoint={false}
      showLibrarySwitcher={true}
      capabilities={['Movies.Read']}
      toolbar={(
        <Toolbar
          name={TOOLBAR_NAME}
          items={[[
            {
              slug: ToolbarItem.BREADCRUMBS,
              render: ToolbarItem.BREADCRUMBS,
            },
          ]]}
        />
      )}
    >
      <div className="watch-now" data-testid="watch-now">
        {/* Each shelf owns its block, so a shelf with nothing on it leaves no hole in the page */}
        <ProceduralLayout
          name="cinema-watch-now"
          isReady={isSuccess}
          hasContent={hasContent}
          emptyTitle={t('empty.title')}
          emptyMessage={t('empty.message')}
        >
          <ProceduralLayout.Block size="natural" bleed>
            <WatchNowHero />
          </ProceduralLayout.Block>
          <ContinueWatchingShelf />
          <RecentlyAddedMoviesShelf />
          <RecentlyAddedTvShelf />
        </ProceduralLayout>
      </div>
    </AppPage>
  )
}

export default WatchNow
