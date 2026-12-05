import { memo, useId, useState } from 'react'
import { generatePath, Link } from 'react-router-dom'
import { Avatar } from '@cardinalapps/branding/avatar'
import { Icon } from '@cardinalapps/branding/icon'
import { Skeleton } from '@cardinalapps/branding/skeleton'
import { EmptyState } from '@cardinalapps/ui/feedback/EmptyState'
import { Progress } from '@cardinalapps/ui/forms/Progress'
import { VirtualList } from '@cardinalapps/ui/media/music'
import { ClockCounterClockwiseIcon, MusicNoteIcon } from '@cardinalapps/ui/shell/Glyphs'
import { focusRing } from '@cardinalapps/ui/shell/Layout'
import { Page } from '@cardinalapps/ui/shell/Page'
import { useAppSelector } from '@cardinalapps/ui/src/hooks/useAppSelector'
import { useHasIndexedMusic } from '@cardinalapps/ui/src/hooks/useHasIndexedMusic'
import { useReleaseCover } from '@cardinalapps/ui/src/hooks/useReleaseCover'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import { formatWithCommas } from '@cardinalapps/ui/src/lib/formatting/number'
import { formatDate, formatTimeAgo } from '@cardinalapps/ui/src/lib/formatting/time'
import { MusicRoutes } from '@cardinalapps/ui/src/lib/net/router'
import type { MusicHistoryEntryType } from '@cardinalapps/ui/src/store/apis/musicHistory'
import { settingsSelectors } from '@cardinalapps/ui/src/store/slices/settings'

import { useHistoryInfiniteQuery } from '../../../pages/History/useHistoryInfiniteQuery'
import { ListToolbar } from '../../lists/ListToolbar'
import { MUSIC_LISTS, useMusicInfiniteList, useReportTotal } from '../../hooks/useMusicInfiniteList'
import strings from './i18n'

const LOADING_ROWS = 12

const Cover = ({ coverId }: { coverId?: number }) => {
  const [src] = useReleaseCover(coverId ?? null)
  const [failed, setFailed] = useState<string | null>(null)

  if (!src || failed === src) {
    return (
      <span className="grid size-full place-items-center text-text-soft">
        <Icon icon={MusicNoteIcon} />
      </span>
    )
  }

  return <img src={src} alt="" loading="lazy" decoding="async" draggable={false} onError={() => setFailed(src)} className="size-full object-cover" />
}

/*
  One play: the track's cover, its title (to its release) and artist, and quietly at the end how
  much of it was heard, when, and by whom.
*/
const HistoryRow = memo(({ entry, showUser }: { entry: MusicHistoryEntryType, showUser: boolean }) => {
  const t = useStrings(strings)
  const { lang } = useAppSelector(settingsSelectors.current)
  const { track, user } = entry
  const release = track?.release
  const releaseTo = release?.musicReleaseId ? generatePath(MusicRoutes.release, { id: release.musicReleaseId }) : undefined
  const title = track?.title?.trim() || t('history.untitled')
  const artist = track?.artists?.[0]?.name
  const percent = Math.round(Math.min(Math.max(entry.progress ?? 0, 0), 1) * 100)
  const guest = user?.designation === 'guest_account'
  const ago = formatTimeAgo(entry.updatedAt, lang, 'exact')
  const who = guest ? t('history.guest') : (user?.cardinalId ? user?.cachedCloudUser?.publicName : undefined) ?? user?.username ?? ''

  return (
    <div data-slot="history-row" data-testid="history-row" data-entry-id={entry.id} className="group/row flex h-[3rem] min-w-0 items-center gap-s px-xs transition-colors duration-fast ease-standard hover:bg-surface-hover motion-reduce:transition-none">
      <span className="size-[2.5rem] shrink-0 overflow-hidden bg-ground-low">
        <Cover coverId={release?.id} />
      </span>

      <span className="flex min-w-0 flex-[3] flex-col justify-center leading-tight md:flex-row md:items-center md:gap-s">
        {releaseTo
          ? <Link to={releaseTo} title={title} data-testid="history-row-title" className={`min-w-0 truncate type-body text-text no-underline hover:underline md:flex-[3] ${focusRing}`}>{title}</Link>
          : <span title={title} className="min-w-0 truncate type-body text-text md:flex-[3]">{title}</span>}
        <span className="flex min-w-0 type-body-s text-text-soft md:flex-[2]">
          {artist && <span title={artist} className="min-w-0 truncate">{artist}</span>}
          <span className="shrink-0 whitespace-nowrap md:hidden">{artist && '\u00a0· '}{ago}</span>
        </span>
      </span>

      <span className="hidden shrink-0 type-body-s md:inline-flex">
        <Progress
          shape="ring"
          label={t('history.progress')}
          value={percent}
          valueText={() => t('history.progress.value', { percent })}
          className="[&_[data-slot=progress-indicator]]:stroke-text-body"
        />
      </span>

      <time dateTime={entry.updatedAt} title={formatDate(entry.updatedAt)} className="hidden w-[16ch] shrink-0 whitespace-nowrap text-end type-body-s tabular-nums text-text-soft md:block">
        {ago}
      </time>

      {showUser && <Avatar name={who} kind={user?.cardinalId ? 'cardinal' : 'guest'} size="sm" label={who || null} title={who} className="hidden border-text-soft text-text-soft md:inline-grid" />}
    </div>
  )
})

HistoryRow.displayName = 'HistoryRow'

const userOf = (entry: MusicHistoryEntryType) => entry.user?.userId ?? entry.user?.username

/*
  Who played each track matters only once more than one person has: a server with one listener
  shows no avatars. Once a second listener appears in the loaded plays, the avatars stay.
*/
const useSeveralListeners = (pages: [MusicHistoryEntryType[], number][] | undefined) => {
  const [several, setSeveral] = useState(false)
  const users = new Set((pages ?? []).flatMap(([entries]) => entries.map(userOf)))
  if (!several && users.size > 1) {
    setSeveral(true)
  }
  return several
}

const HistoryRowSkeleton = () => (
  <div aria-hidden="true" className="flex h-[3rem] items-center gap-s px-xs">
    <Skeleton className="block size-[2.5rem] shrink-0" />
    <Skeleton className="block h-[0.75em] flex-[3]" />
    <Skeleton className="hidden h-[0.75em] flex-[2] md:block" />
    <span className="hidden w-[16ch] shrink-0 md:block" />
  </div>
)

const Loading = () => (
  <div aria-hidden="true" data-testid="history-loading">
    {Array.from({ length: LOADING_ROWS }, (_, i) => <HistoryRowSkeleton key={i} />)}
  </div>
)

const HistoryList = ({ labelledBy, onTotal }: { labelledBy: string, onTotal: (total: number) => void }) => {
  const t = useStrings(strings)
  const query = useHistoryInfiniteQuery(MUSIC_LISTS.history.virtualViewName, MUSIC_LISTS.history.toolbarName)
  const { hasIndexedMusic, known } = useHasIndexedMusic()
  useReportTotal(onTotal, query)
  const showUser = useSeveralListeners(query.data?.pages)

  if (query.isLoading || !known) {
    return <Loading />
  }

  if (query.isSuccess && !query.data?.pages?.[0]?.[1]) {
    return hasIndexedMusic
      ? <EmptyState icon={ClockCounterClockwiseIcon} title={t('history.empty.title')} data-testid="history-empty">{t('history.empty.message')}</EmptyState>
      : <EmptyState icon={MusicNoteIcon} title={t('history.no-music.title')} data-testid="history-no-music">{t('history.no-music.message')}</EmptyState>
  }

  return (
    <VirtualList
      virtualViewName={MUSIC_LISTS.history.virtualViewName}
      data={query.data}
      paging={query}
      placeholder={<HistoryRowSkeleton />}
      renderItem={(entry) => <HistoryRow entry={entry} showUser={showUser} />}
      aria-labelledby={labelledBy}
      data-testid="history-list"
    />
  )
}

/*
  What this server has played, newest first unless reversed, one line per play.
*/
const History = () => {
  const t = useStrings(strings)
  const titleId = useId()
  const list = useMusicInfiniteList('history')

  return (
    <Page
      title={<span id={titleId}>{t('history.title')}</span>}
      data-testid="history-page"
      actions={(
        <ListToolbar
          toolbar={list.toolbar}
          defaults={list.defaults}
          count={list.total ? t(list.total === 1 ? 'history.count.one' : 'history.count.other', { num: formatWithCommas(list.total) }) : undefined}
          directions={{ ASC: t('history.order.asc'), DESC: t('history.order.desc') }}
        />
      )}
    >
      {list.ready ? <HistoryList key={list.listKey} labelledBy={titleId} onTotal={list.onTotal} /> : <Loading />}
    </Page>
  )
}

export default History
