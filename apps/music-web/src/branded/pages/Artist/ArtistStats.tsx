import { useId } from 'react'
import { Skeleton } from '@cardinalapps/branding/skeleton'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'

import { UNKNOWN } from '../../../pages/Artist/artistMeta'
import type { MetaRow } from '../../../pages/Artist/artistMeta'

import strings from './i18n'

type StatsSectionProps = {
  title: string,
  rows: MetaRow[],
  loading: boolean,
  'data-testid'?: string,
}

/*
  One section of the artist's figures: its label, then each figure's name and value on a line,
  aligned on two columns. Values shimmer while the summary is on its way; an unknown one is a dash.
*/
export const StatsSection = ({ title, rows, loading, 'data-testid': testId }: StatsSectionProps) => {
  const t = useStrings(strings)
  const titleId = useId()

  return (
    <section aria-labelledby={titleId} data-testid={testId} className="flex flex-col gap-s">
      <h2 id={titleId} className="m-0 type-label text-label">{title}</h2>
      <dl className="m-0 grid grid-cols-[minmax(7rem,auto)_minmax(0,1fr)] gap-x-m gap-y-xs">
        {rows.map((row) => (
          <div key={row.labelKey} className="contents">
            <dt className="type-body-s text-text-soft">{t(row.labelKey)}</dt>
            <dd className="m-0 min-w-0 break-words type-body-s tabular-nums text-text-body">
              {loading ? <Skeleton className="block h-[1em] w-2/3" /> : (row.value || UNKNOWN)}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
