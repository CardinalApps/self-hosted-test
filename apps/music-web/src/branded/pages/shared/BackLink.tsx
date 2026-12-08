import { Link } from 'react-router-dom'
import { CaretLeftIcon, Icon } from '@cardinalapps/branding/icon'
import { focusRing } from '@cardinalapps/ui/shell/Layout'

// The way back to a detail page's list, as legacy's breadcrumb led: "‹ Artists", "‹ Releases".
export const BackLink = ({ to, label, 'data-testid': testId }: { to: string, label: string, 'data-testid'?: string }) => (
  <Link to={to} className={`inline-flex w-fit items-center gap-2xs type-body-s text-text-soft no-underline hover:text-text ${focusRing}`} data-testid={testId}>
    <Icon icon={CaretLeftIcon} className="rtl:-scale-x-100" />
    {label}
  </Link>
)
