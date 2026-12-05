import { useSelector } from 'react-redux'
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@cardinalapps/branding/popover'

import useServerActivity from '../../../../components/features/AppHeader/componenets/useServerActivity'
import globalStrings from '../../../../i18n/global'
import useContextAwareLink from '../../../../hooks/useContextAwareLink'
import { useStrings } from '../../../../hooks/useStrings'
import { CardinalApp } from '../../../../lib/env/cardinal'
import { formatWithCommas } from '../../../../lib/formatting/number'
import { settingsSelectors } from '../../../../store/slices/settings'

import { LightningIcon } from '../../Glyphs'
import { focusRing } from '../../Layout'
import { HeaderButton } from './HeaderButton'
import strings from './i18n'

/*
  What the server is busy with, as the legacy header's activity icon reads it (`useServerActivity`):
  indexing progress, with Indexing.Read, and the running jobs, with Jobs.Read.
*/
export const useActivity = () => {
  const activity = useServerActivity()
  const indexing = activity.userCanReadIndexing && activity.indexingIsActive
    ? { done: formatWithCommas(activity.filesDone), of: formatWithCommas(activity.filesFound) }
    : null
  const jobs = activity.userCanReadJobs ? activity.activeJobs ?? [] : []

  return { indexing, jobs, active: Boolean(indexing) || jobs.length > 0 }
}

const row = 'flex items-baseline justify-between gap-m py-2xs type-body-s text-text no-underline'

// One line of the popover, a link to the Admin page that runs it where there is a way there.
const ActivityRow = ({ app, path, name, status, newTab }: { app: CardinalApp, path: string, name: string, status: string, newTab: boolean }) => {
  const link = useContextAwareLink(app, path)
  const content = (
    <>
      <span className="min-w-0 truncate">{name}</span>
      <span className="shrink-0 text-text-soft tabular-nums">{status}</span>
    </>
  )

  return link.path
    ? <a href={link.path} target={newTab ? '_blank' : undefined} className={`${row} hover:underline ${focusRing}`}>{content}</a>
    : <p className={`m-0 ${row}`}>{content}</p>
}

/*
  The header's activity button: shown while the server indexes or runs a job, with a dot, and
  what it's doing in a popover. While nothing runs there is nothing to say, so it isn't shown.
*/
export const ActivityButton = () => {
  const t = useStrings(strings)
  const global = useStrings(globalStrings)
  const { open_apps_in_new_tab: newTab } = useSelector(settingsSelectors.current) as { open_apps_in_new_tab?: boolean }
  const { indexing, jobs, active } = useActivity()

  if (!active) {
    return null
  }

  return (
    <Popover>
      <PopoverTrigger render={<HeaderButton icon={LightningIcon} label={t('header.activity.busy')} marked data-testid="header-activity" />} />
      <PopoverContent align="end" data-testid="header-activity-popover" className="w-[min(calc(100vw-2*var(--cb-space-s)),18rem)] max-w-none">
        <PopoverTitle className="m-0 type-label text-label">{t('header.activity')}</PopoverTitle>
        <div className="flex w-full flex-col">
          {indexing && (
            <ActivityRow app={CardinalApp.ADMIN} path="/indexing" name={t('header.activity.indexing')} status={`${indexing.done}/${indexing.of}`} newTab={Boolean(newTab)} />
          )}
          {jobs.map((job) => (
            <ActivityRow
              key={job.jobId}
              app={CardinalApp.ADMIN}
              path="/jobs"
              name={global.dynamic(`job.${job.type}.name`, job.type)}
              status={global.dynamic(`job.status.${job.status}`, job.status)}
              newTab={Boolean(newTab)}
            />
          ))}
        </div>
      </PopoverContent>
    </Popover>
  )
}
