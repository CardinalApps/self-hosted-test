import AppPage from '@cardinalapps/ui/src/components/features/AppBase/AppPage'
import Toolbar from '@cardinalapps/ui/src/components/interaction/Toolbar'
import { ToolbarItem } from '@cardinalapps/ui/src/components/interaction/Toolbar/types'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'

import { PAGE_LAYOUT } from '@cardinalapps/ui/src/store/slices/layout/constants'

import HistoryList from './HistoryList'

import i18n from './i18n.json'
import './styles.css'

const TOOLBAR_NAME = 'cinema-history-toolbar'
const VIRTUAL_VIEW_NAME = 'cinema-history-page'

function HistoryPage() {
  const t = useStrings(i18n)

  return (
    <AppPage
      layout={PAGE_LAYOUT.virtual}
      pageTitle={t('title')}
      restoreScrollPoint={false}
      capabilities={['CinemaHistory.Read']}
      toolbar={(
        <Toolbar
          name={TOOLBAR_NAME}
          virtualViewName={VIRTUAL_VIEW_NAME}
          items={[
            [
              {
                slug: ToolbarItem.BREADCRUMBS,
                render: ToolbarItem.BREADCRUMBS,
              },
            ],
            [
              {
                slug: 'order',
                render: ToolbarItem.ORDER,
                initialValue: 'DESC',
              },
            ],
            [
              {
                slug: ToolbarItem.RESET,
                render: ToolbarItem.RESET,
              },
            ],
          ]}
        />
      )}
    >
      <HistoryList
        virtualViewName={VIRTUAL_VIEW_NAME}
        toolbarName={TOOLBAR_NAME}
      />
    </AppPage>
  )
}

export default HistoryPage
