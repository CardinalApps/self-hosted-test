import type { ReactNode } from 'react'
import { LockSimpleIcon } from '@cardinalapps/branding/icon'

import { useCapabilityCheck } from '../../../hooks/useHasCapability'
import { useStrings } from '../../../hooks/useStrings'
import { EmptyState } from '../../feedback/EmptyState'
import { useLoadError } from '../../feedback/StateView'

import { gutter } from '../Layout'
import { pageArrival } from '../Page'
import { allows, asked } from './access'
import type { PageAccess } from './access'
import strings from './i18n'

export type PageGateProps = {
  // What the page asks of the account's roles; nothing lets everyone in.
  access?: PageAccess,
  // Names what the account can't use, in the refusal: "artists", "your history".
  what: string,
  children: ReactNode,
}

/*
  A page the account's roles don't allow, as the legacy page frame refused it, before the page
  asks the server for anything: what can't be used, and the capability it takes.
*/
export const PageGate = ({ access, what, children }: PageGateProps) => {
  const t = useStrings(strings)
  const has = useCapabilityCheck()
  const loadError = useLoadError()

  if (!access || allows(access, has)) {
    return children
  }

  const refused = loadError({ status: 403 }, what)
  const names = asked(access)

  return (
    <div data-testid="access-denied" data-slot="state-view" data-state="forbidden" className={`flex flex-1 flex-col items-center justify-center py-xl ${gutter} ${pageArrival}`}>
      <EmptyState icon={LockSimpleIcon} title={refused.title}>
        {refused.message}
        <span className="mt-2xs block type-body-s text-text-soft" data-testid="access-denied-capability">
          {names.length > 1 ? t('page-gate.any-of', { capabilities: names.join(', ') }) : names[0]}
        </span>
      </EmptyState>
    </div>
  )
}
