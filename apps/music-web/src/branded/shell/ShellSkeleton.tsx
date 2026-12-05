import { useSelector } from 'react-redux'
import { useLocation } from 'react-router-dom'
import { AppShell } from '@cardinalapps/ui/shell/AppShell'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import { layoutSelectors } from '@cardinalapps/ui/src/store/slices/layout'
import { SIDEBAR_MODE } from '@cardinalapps/ui/src/store/slices/layout/constants'

import strings from '../i18n'
import { SECTIONS, sectionAt } from './navigation'
import PageSkeleton from './PageSkeleton'
import Wordmark from './Wordmark'

/*
  The signed-in app's frame before the session is confirmed: the header with the wordmark, the
  sections and the page's skeleton, so a returning listener sees the app at once rather than a
  loading screen.
*/
const ShellSkeleton = () => {
  const t = useStrings(strings)
  const { pathname } = useLocation()
  const sidebarMode = useSelector(layoutSelectors.sidebarMode)
  const at = sectionAt(pathname)

  return (
    <AppShell
      layout="sidebar"
      data-testid="app-shell-skeleton"
      brand={<Wordmark />}
      nav={SECTIONS.map((section) => ({
        id: section.id,
        label: t(`branded.nav.${section.id}`),
        to: section.root,
        icon: section.icon,
        active: at?.section.id === section.id,
        atRoot: at?.section.id === section.id && at.atRoot,
      }))}
      navLabel={t('branded.nav.label')}
      navCollapsed={sidebarMode === SIDEBAR_MODE.collapsed}
    >
      <PageSkeleton />
    </AppShell>
  )
}

export default ShellSkeleton
