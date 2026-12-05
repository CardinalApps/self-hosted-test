import { StateView, useLoadError } from '@cardinalapps/ui/feedback/StateView'
import { ArtistTile, ArtistTileSkeleton, VirtualList } from '@cardinalapps/ui/media/music'
import { MicrophoneStageIcon } from '@cardinalapps/ui/shell/Glyphs'
import { Page } from '@cardinalapps/ui/shell/Page'
import { useToolbarState } from '@cardinalapps/ui/src/components/interaction/Toolbar/useToolbarState'
import { useAppDispatch } from '@cardinalapps/ui/src/hooks/useAppDispatch'
import { useAppSelector } from '@cardinalapps/ui/src/hooks/useAppSelector'
import useAppUrl from '@cardinalapps/ui/src/hooks/useAppUrl'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import { formatWithCommas } from '@cardinalapps/ui/src/lib/formatting/number'
import type { MusicArtistType } from '@cardinalapps/ui/src/store/apis/musicArtists'
import { layoutActions, layoutSelectors } from '@cardinalapps/ui/src/store/slices/layout'

import { useArtistsInfiniteQuery } from '../../../pages/Artists/useArtistsInfiniteQuery'
import { ListToolbar } from '../../lists/ListToolbar'
import strings from './i18n'

// The legacy page's toolbar and view names, so a saved sort and place carry across builds.
const TOOLBAR_NAME = 'music-artists-toolbar'
const VIEW_NAME = 'artists-page'

// The legacy toolbar's starting values: its order item's default and its order-by item's `initialValue`.
const DEFAULTS = { order: 'ASC', orderBy: 'name' }
const ORDER_BY = ['name', 'createdAt']

const LOADING_ROWS = 12

// "1–8 of 1,424", from the saved view the list keeps up to date, as the legacy toolbar counted.
const Count = () => {
  const t = useStrings(strings)
  const view = useAppSelector((state) => layoutSelectors.virtualViews(state)?.[VIEW_NAME])

  if (!view?.start || !view?.end || !view?.total) {
    return null
  }

  return <>{t('artists.count', { from: formatWithCommas(view.start), to: formatWithCommas(view.end), total: formatWithCommas(view.total) })}</>
}

/*
  The list itself, over the legacy page's query. It starts on the page that holds the saved view's
  first row, read as it mounts; the page mounts a new one for each sort.
*/
const ArtistsList = () => {
  const t = useStrings(strings)
  const appUrl = useAppUrl()
  const loadError = useLoadError()
  const query = useArtistsInfiniteQuery(VIEW_NAME, TOOLBAR_NAME)
  const total = query.data?.pages?.[0]?.[1] ?? 0

  if (query.isError && !query.data) {
    const error = loadError(query.error, t('artists.what'))
    return <StateView kind="error" level={2} {...error} onRetry={error.retry ? () => { void query.refetch() } : undefined} />
  }

  if (query.isSuccess && total === 0) {
    return <StateView kind="empty" icon={MicrophoneStageIcon} title={t('artists.empty.title')} message={t('artists.empty.message')} />
  }

  if (query.isLoading) {
    return (
      <div aria-hidden="true" data-testid="artists-loading">
        {Array.from({ length: LOADING_ROWS }, (_, index) => <ArtistTileSkeleton key={index} />)}
      </div>
    )
  }

  return (
    <VirtualList<MusicArtistType>
      virtualViewName={VIEW_NAME}
      data={query.data}
      paging={query}
      aria-label={t('artists.list')}
      data-testid="artists-list"
      placeholder={<ArtistTileSkeleton />}
      renderItem={(artist) => (
        <ArtistTile
          artistId={artist.musicArtistId}
          name={artist.name}
          to={appUrl('artist', { params: { ':id': artist.musicArtistId ?? '' } })}
          numReleases={artist.releases?.length || 0}
          numTracks={artist.tracks?.length || 0}
        />
      )}
    />
  )
}

/*
  Every artist in the chosen libraries, A to Z by default, in one list that loads as it scrolls
  and keeps only the rows near the screen. Sort and place are kept where the legacy page keeps
  them; a new sort starts at its top rather than at the old sort's place.
*/
const Artists = () => {
  const t = useStrings(strings)
  const dispatch = useAppDispatch()
  const toolbar = useToolbarState({ name: TOOLBAR_NAME, defaults: DEFAULTS, virtualViewName: VIEW_NAME })
  const values = { ...DEFAULTS, ...toolbar.values }

  const fromTop = <A extends unknown[]>(action: (...args: A) => void) => (...args: A) => {
    dispatch(layoutActions.removeVirtualView(VIEW_NAME))
    action(...args)
  }

  return (
    <Page
      title={t('artists.title')}
      data-testid="artists-page"
      actions={(
        <ListToolbar
          toolbar={{ values: toolbar.values, set: fromTop(toolbar.set), reset: fromTop(toolbar.reset) }}
          defaults={DEFAULTS}
          count={<Count />}
          orderBy={ORDER_BY.map((id) => ({ id, label: t.dynamic(`artists.order-by.${id}`, id) }))}
          data-testid="artists-toolbar"
        />
      )}
    >
      <ArtistsList key={`${values.orderBy}:${values.order}`} />
    </Page>
  )
}

export default Artists
