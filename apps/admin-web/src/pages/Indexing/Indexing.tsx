import { useEffect } from 'react'
import { useSelector, useDispatch } from 'react-redux'

import AppPage from '@cardinalapps/ui/src/components/features/AppBase/AppPage'
import { settingsSelectors } from '@cardinalapps/ui/src/store/slices/settings'
import { indexingActions, SSEIndexingUpdate } from '@cardinalapps/ui/src/store/slices/indexing'
import mediaServerAPI from '@cardinalapps/ui/src/lib/mediaServer/mediaServerAPI'

import NewRun from './sections/NewRun'
import OverallProgress from './sections/OverallProgress'
import MediaProgress from './sections/MediaProgress'
import Files from './sections/Files'
import Folders from './sections/Folders'
import RunsHistory from './sections/RunsHistory'
import CardGrid from '@cardinalapps/ui/src/components/layout/CardGrid'
import { PAGE_LAYOUT } from '@cardinalapps/ui/src/store/slices/layout'
import Toolbar from '@cardinalapps/ui/src/components/interaction/Toolbar'
import { ToolbarItem } from '@cardinalapps/ui/src/components/interaction/Toolbar/types'

import i18n from './i18n.json'
import './styles.css'

const TOOLBAR_NAME = 'admin-indexing'

function IndexingCards() {
  const dispatch = useDispatch()

  /**
   * Fetch the current indexing state on page load, once for every section. It
   * lives below AppPage so that it only runs after the capability check passes.
   */
  useEffect(() => {
    let ignore = false
    mediaServerAPI('/index/state')
      .then((res: SSEIndexingUpdate) => {
        if (!ignore) {
          dispatch(indexingActions.setServerState(res))
        }
      })
      .catch(() => {
        console.error('Could not fetch indexing state')
      })

    return () => {
      ignore = true
    }
  }, [])

  return (
    <CardGrid rowHeight='xl' className='indexing'>
      <NewRun />
      <OverallProgress />
      <MediaProgress />
      <Files />
      <Folders />
      <RunsHistory />
    </CardGrid>
  )
}

function Indexing() {
  const { lang } = useSelector(settingsSelectors.current)

  return (
    <AppPage
      layout={PAGE_LAYOUT.standard}
      pageTitle={i18n['title'][lang]}
      capabilities={['Indexing.Read']}
      toolbar={(
        <Toolbar
          name={TOOLBAR_NAME}
          items={[
            [
              {
                slug: ToolbarItem.BREADCRUMBS,
                render: ToolbarItem.BREADCRUMBS,
              },
            ],
          ]}
        />
      )}
    >
      <IndexingCards />
    </AppPage>
  )
}

export default Indexing
