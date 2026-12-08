import { useContext, useMemo } from 'react'
import clsx from 'clsx'

import AppPage from '@cardinalapps/ui/src/components/features/AppBase/AppPage'
import Card from '@cardinalapps/ui/src/components/layout/Card'
import DiskMap from '@cardinalapps/ui/src/components/interaction/DiskMap'
import { NetworkError } from '@cardinalapps/ui/src/components/layout/AccessError/AccessError'
import { RouterContext } from '@cardinalapps/ui/src/context/router'
import { useAppSelector } from '@cardinalapps/ui/src/hooks/useAppSelector'
import { settingsSelectors } from '@cardinalapps/ui/src/store/slices/settings'
import { PAGE_LAYOUT } from '@cardinalapps/ui/src/store/slices/layout/constants'
import { MusicTrackType } from '@cardinalapps/ui/src/store/apis/musicTracks'
import Toolbar from '../../../../../libraries/ui/src/components/interaction/Toolbar'
import { ToolbarItem } from '../../../../../libraries/ui/src/components/interaction/Toolbar/types'
import { MusicRoutes } from '../../../../../libraries/ui/src/lib/net/router'

import ArtistMeta from './ArtistMeta'
import ArtistPlayActions from './ArtistPlayActions'
import ArtistTimeline from './ArtistTimeline'
import { discographyTracks } from './discography'
import { useArtistDiskMap } from './useArtistDiskMap'
import { useArtistPageData } from './useArtistPageData'

import i18n from './i18n.json'

import './styles.css'

const TOOLBAR_NAME = 'music-artist-toolbar'

/* Stands in for a release whose cover art can't be read, so band colors stay aligned. A mid
   grey rather than a background tint, so the band still reads as a band. */
const NO_COVER_COLOR = 'var(--text-color-4)'

function ArtistPage() {
  const { useParams } = useContext(RouterContext)
  const params = useParams()
  const artistId = params?.id as string

  const {
    data,
    isLoading,
    error,
    isLoadingTracks,
    releasesError,
    discography,
    releaseCovers,
    coverColors: backgroundColors,
  } = useArtistPageData(artistId)

  const { enable_glass, lang } = useAppSelector(settingsSelectors.current)

  const {
    blocks: diskMapBlocks,
    chronological,
    groupImages: diskMapCovers,
    groupLinks: releaseLinks,
  } = useArtistDiskMap({ files: data?.summary?.files, discography, releaseCovers, lang })

  const diskMapPalette = useMemo(
    () => chronological.map((entry) => releaseCovers[entry.musicReleaseId]?.color || NO_COVER_COLOR),
    [chronological, releaseCovers],
  )

  return (
    // The page title is the category rather than the artist, so it would head the page wrongly
    <AppPage
      className="music-artist-page"
      layout={PAGE_LAYOUT.standard}
      pageTitle={i18n['music-artist.title']['en']}
      showMobileTitle={false}
      networkError={(error ?? releasesError) as NetworkError}
      capabilities={['MusicArtists.Read']}
      animatedGradientColors={backgroundColors}
      toolbar={(
        <Toolbar
          name={TOOLBAR_NAME}
          items={[[
            {
              slug: ToolbarItem.BREADCRUMBS,
              render: ToolbarItem.BREADCRUMBS,
              extra: {
                rootLink: MusicRoutes.artists,
                crumbs: [{ label: data?.name }],
              },
            },
          ]]}
        />
      )}
    >
      <div className="artist-layout">
        <Card className={clsx('artist-hero-card', enable_glass && 'glass')} padding="thin">
          <div className="artist-hero-cols">
            <DiskMap
              className="artist-disk-map"
              blocks={diskMapBlocks}
              palette={diskMapPalette}
              loading={isLoading}
              groupLinks={releaseLinks}
              groupImages={diskMapCovers}
            />

            <ArtistMeta
              artist={data}
              tracks={discographyTracks(discography) as MusicTrackType[]}
              loading={isLoading}
            />
          </div>
        </Card>

        <ArtistPlayActions
          artistId={artistId}
          discography={discography}
        />

        <ArtistTimeline
          discography={discography}
          loading={isLoading}
          tracksPending={isLoadingTracks}
        />
      </div>
    </AppPage>
  )
}

export default ArtistPage
