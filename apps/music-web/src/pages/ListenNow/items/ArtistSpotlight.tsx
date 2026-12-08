import Card from '@cardinalapps/ui/src/components/layout/Card'
import Shimmer from '@cardinalapps/ui/src/components/layout/Shimmer'
import Spotlight from '@cardinalapps/ui/src/components/interaction/Spotlight'
import Tags from '@cardinalapps/ui/src/components/interaction/Tags'
import H3 from '@cardinalapps/ui/src/components/typography/H3'
import { useAppSelector } from '@cardinalapps/ui/src/hooks/useAppSelector'
import useAppUrl from '@cardinalapps/ui/src/hooks/useAppUrl'
import { settingsSelectors } from '@cardinalapps/ui/src/store/slices/settings'
import { MusicArtistSpotlightType } from '@cardinalapps/ui/src/store/apis/recommendations'

import DynamicQueueActionButton from '../../../components/DynamicQueueActionButton'
import { formatShortDate } from '../../../utils/date'
import { ARTIST_REASONS, reasonKind, useArtistSpotlight } from './useSpotlights'

import i18n from '../i18n.json'

// Renders the reason the server picked the artist as one friendly sentence
const reasonSentence = (spotlight: MusicArtistSpotlightType, lang: string): string => {
  const { trackTitle } = spotlight.reason
  const sentence = i18n[`artist-spotlight.reason.${reasonKind(spotlight.reason, ARTIST_REASONS)}`][lang]

  return trackTitle ? sentence.replace('{track}', trackTitle) : sentence
}

type ArtistSpotlightProps = {
  /** This block's position among the page's spotlights; each gets a different artist and reason. */
  position?: number,
}

// The spotlighted artist of the day, with the reason it was picked
function ArtistSpotlight({ position = 0 }: ArtistSpotlightProps) {
  const appUrl = useAppUrl()
  const { lang } = useAppSelector(settingsSelectors.current)

  const { isLoading, spotlight, cover, stats: counts } = useArtistSpotlight(position)

  if (isLoading) {
    return <Shimmer />
  }

  if (!spotlight) {
    return (
      <Card header={<H3>{i18n['artist-spotlight.title'][lang]}</H3>}>
        <p>{i18n['artist-spotlight.empty'][lang]}</p>
      </Card>
    )
  }

  const stats = counts.map(({ kind, num }) => (
    i18n[`artist-spotlight.num-${kind}.${num === 1 ? 'singular' : 'plural'}`][lang].replace('{num}', String(num))
  ))

  return (
    <Spotlight
      kicker={`${i18n['artist-spotlight.title'][lang]} #${position + 1}`}
      date={formatShortDate(new Date(), lang)}
      title={spotlight.name}
      titleLink={appUrl('artist', {
        params: {
          ':id': spotlight.musicArtistId,
        },
      })}
      reason={reasonSentence(spotlight, lang)}
      image={cover?.src}
      imageColor={cover?.color}
      stats={!!stats.length && <Tags tags={stats} size="small" />}
      actions={
        <>
          <DynamicQueueActionButton
            dynamicQueueType={spotlight.queueType}
            buttonId="artist-spotlight"
            seedMediaType="music_artist"
            seedMediaId={spotlight.musicArtistId}
            icon="fas fa-star"
            label={i18n['action-buttons.spotlight'][lang]}
          />
          <DynamicQueueActionButton
            dynamicQueueType="house_mix"
            seedMediaType="music_artist"
            seedMediaId={spotlight.musicArtistId}
            icon="fas fa-dna"
            label={i18n['action-buttons.house-mix'][lang]}
          />
        </>
      }
    />
  )
}

export default ArtistSpotlight
