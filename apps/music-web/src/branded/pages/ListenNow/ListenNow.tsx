import { MusicNotesIcon } from '@cardinalapps/branding/icon'
import { StateView } from '@cardinalapps/ui/feedback/StateView'
import { ArtworkWash } from '@cardinalapps/ui/media/ArtworkColor'
import { Page } from '@cardinalapps/ui/shell/Page'
import { Entrance, staggerRows } from '@cardinalapps/ui/shell/Motion'
import { useHasIndexedMusic } from '@cardinalapps/ui/src/hooks/useHasIndexedMusic'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'

import { useHasFreshMusic } from '../../../hooks/useHasFreshMusic'
import {
  useFavoriteTracks,
  useHotTracks,
  useMostPlayedTracks,
  useNewestReleases,
  useReleasesWithFavorites,
} from '../../../pages/ListenNow/items/useListenNowData'
import { useArtistSpotlight } from '../../../pages/ListenNow/items/useSpotlights'
import appStrings from '../../i18n'
import { DnaIcon, LeafIcon, PlantIcon, ShuffleIcon } from './glyphs'
import { Lazy } from './Lazy'
import { MixButton } from './MixButton'
import { NewestArtists, NewestArtistsSkeleton } from './NewestArtists'
import { ReleaseShelf } from './ReleaseShelf'
import { ArtistSpotlightLead, PickSkeleton, ReleaseSpotlight, TrackSpotlight } from './Spotlights'
import { TrackShelf, TrackShelfSkeleton } from './TrackShelf'
import strings from './i18n'

const Mixes = () => {
  const t = useStrings(strings)
  const hasFreshMusic = useHasFreshMusic()

  return (
    <div role="group" aria-label={t('listen-now.mixes')} data-testid="listen-now-mixes" className="grid grid-cols-2 gap-xs sm:flex sm:flex-wrap">
      <MixButton type="house_mix" icon={DnaIcon} label={t('listen-now.house-mix')} data-testid="mix-house-mix" />
      <MixButton type="true_shuffle" icon={ShuffleIcon} label={t('listen-now.true-shuffle')} data-testid="mix-true-shuffle" />
      <MixButton type="fresh_music" icon={PlantIcon} label={t('listen-now.fresh-music')} disabled={!hasFreshMusic} data-testid="mix-fresh-music" />
      <MixButton type="fresh_release" icon={LeafIcon} label={t('listen-now.fresh-release')} disabled={!hasFreshMusic} data-testid="mix-fresh-release" />
    </div>
  )
}

const MostPlayed = () => {
  const t = useStrings(strings)
  const { items, isLoading } = useMostPlayedTracks()

  return <TrackShelf title={t('listen-now.most-played')} shelfId="most-played" tracks={items} isLoading={isLoading} empty={t('listen-now.most-played.empty')} />
}

const Favorites = () => {
  const t = useStrings(strings)
  const { items, isLoading } = useFavoriteTracks()

  return <TrackShelf title={t('listen-now.favorites')} shelfId="favorite-tracks" tracks={items} isLoading={isLoading} empty={t('listen-now.favorites.empty')} />
}

const HotTracks = () => {
  const t = useStrings(strings)
  const { items, isLoading } = useHotTracks()
  return (
    <TrackShelf
      title={t('listen-now.hot-tracks')}
      shelfId="hot-tracks"
      tracks={items}
      isLoading={isLoading}
      empty={t('listen-now.hot-tracks.empty')}
      hint={t('listen-now.hot-tracks.note')}
      skeletonRows={1}
    />
  )
}

const NewestReleases = () => {
  const t = useStrings(strings)
  const { items, isLoading } = useNewestReleases()

  return <ReleaseShelf title={t('listen-now.newest-releases')} shelfId="newest-releases" releases={items} isLoading={isLoading} empty={t('listen-now.newest-releases.empty')} withArtists={false} />
}

const ReleasesWithFavorites = () => {
  const t = useStrings(strings)
  const { items, isLoading } = useReleasesWithFavorites()

  return <ReleaseShelf title={t('listen-now.releases-with-favorites')} shelfId="releases-with-favorites" releases={items} isLoading={isLoading} empty={t('listen-now.releases-with-favorites.empty')} />
}

const pair = 'grid gap-l xl:grid-cols-2 xl:gap-l'

/*
  The first page: four mixes, today's artist pick as the one lead, then the shelves in the legacy
  page's order, each under one label and spaced apart rather than boxed. Every block below the lead
  mounts as it nears the screen, as legacy's do. With no music on the server at all, one quiet line.
*/
const ListenNow = () => {
  const t = useStrings(strings)
  const app = useStrings(appStrings)
  const { hasIndexedMusic, known } = useHasIndexedMusic()
  const lead = useArtistSpotlight(0)

  const body = () => {
    if (!known) {
      return <StateView kind="loading" />
    }

    if (!hasIndexedMusic) {
      return <StateView kind="empty" icon={MusicNotesIcon} title={t('listen-now.empty.title')} message={t('listen-now.empty.message')} />
    }

    return (
      // Clipped so the rails, which bleed into the page's gutter, end at the page's measure.
      <div className={`flex flex-col gap-l overflow-x-clip [overflow-clip-margin:var(--cb-space-2xs)] md:gap-xl ${staggerRows}`}>
        <Mixes />
        <ArtistSpotlightLead data={lead} />
        <Lazy placeholder={<TrackShelfSkeleton title={t('listen-now.most-played')} shelfId="most-played" />}><MostPlayed /></Lazy>
        <Lazy placeholder={<TrackShelfSkeleton title={t('listen-now.favorites')} shelfId="favorite-tracks" />}><Favorites /></Lazy>
        <Lazy placeholder={<ReleaseShelf title={t('listen-now.newest-releases')} shelfId="newest-releases" releases={[]} isLoading empty="" withArtists={false} />}><NewestReleases /></Lazy>
        <Lazy placeholder={<ReleaseShelf title={t('listen-now.releases-with-favorites')} shelfId="releases-with-favorites" releases={[]} isLoading empty="" />}><ReleasesWithFavorites /></Lazy>
        <Lazy placeholder={<NewestArtistsSkeleton />}><NewestArtists /></Lazy>
        <div className={pair}>
          <Lazy placeholder={<PickSkeleton />}><ReleaseSpotlight position={0} /></Lazy>
          <Lazy placeholder={<PickSkeleton />}><ReleaseSpotlight position={1} /></Lazy>
        </div>
        <Lazy placeholder={<TrackShelfSkeleton title={t('listen-now.hot-tracks')} shelfId="hot-tracks" rows={1} />}><HotTracks /></Lazy>
        <div className={pair}>
          <Lazy placeholder={<PickSkeleton />}><TrackSpotlight position={0} /></Lazy>
          <Lazy placeholder={<PickSkeleton />}><TrackSpotlight position={1} /></Lazy>
        </div>
        <p className="m-0 text-center type-body-s text-text-soft" data-testid="listen-now-fin">{t('listen-now.fin')}</p>
      </div>
    )
  }

  return (
    <Entrance ready={known}>
      <div className="relative isolate">
        {hasIndexedMusic && <ArtworkWash color={lead.cover?.color} />}
        <Page title={app('branded.page.listen-now')} data-testid="listen-now-page">
          {body()}
        </Page>
      </div>
    </Entrance>
  )
}

export default ListenNow
