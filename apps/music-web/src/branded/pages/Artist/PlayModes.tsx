import { useMemo } from 'react'
import type { MouseEvent } from 'react'
import { Button } from '@cardinalapps/branding/button'
import { DotsThreeIcon, Icon, PlayIcon } from '@cardinalapps/branding/icon'
import { useOptionsSheet } from '@cardinalapps/ui/forms/OptionsSheet'
import { useSharedVisiblePlayer } from '@cardinalapps/ui/players/audio/hooks'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'

import { artistPlayModes } from '../../../pages/Artist/artistPlayModes'
import type { ArtistPlayMode, ArtistPlayModeKey } from '../../../pages/Artist/artistPlayModes'
import type { DiscographyEntry } from '../../../pages/Artist/discography'
import { useDynamicQueueAction } from '../../../hooks/useDynamicQueueAction'
import { useQueueVerbs } from '../../../hooks/useQueueVerbs'

import strings from './i18n'

type Verb = 'play' | 'playNext' | 'addToQueue'

const MODE_LABELS: Record<ArtistPlayModeKey, string> = {
  'play': 'music-artist.play-actions.play',
  'chronology': 'music-artist.play-actions.chronology',
  'true-shuffle': 'music-artist.play-actions.true-shuffle',
  'favorites': 'music-artist.play-actions.favorites',
  'unheard': 'music-artist.play-actions.unheard',
  'top-tracks': 'music-artist.play-actions.top-tracks',
}

type PlayModesProps = {
  artistId: string,
  name: string,
  // Newest release first, the order Play uses.
  discography: DiscographyEntry[],
}

/*
  The artist's ways to play. Play (newest release first) is the page's one red action and Shuffle
  sits beside it; every other mode, the queue verbs for each, and the two server mixes seeded by
  the artist are one "more" button away, so the hero carries three controls rather than ten.
*/
export const PlayModes = ({ artistId, name, discography }: PlayModesProps) => {
  const t = useStrings(strings)
  const openSheet = useOptionsSheet()
  const [visiblePlayer] = useSharedVisiblePlayer()
  const verbs = useQueueVerbs(visiblePlayer)
  const modes = useMemo(() => artistPlayModes(discography), [discography])
  const byKey = Object.fromEntries(modes.map((mode) => [mode.key, mode])) as Record<ArtistPlayModeKey, ArtistPlayMode>
  const mixes = {
    house_mix: useDynamicQueueAction({ type: 'house_mix', seedType: 'music_artist', seedId: artistId }),
    undertow: useDynamicQueueAction({ type: 'undertow', seedType: 'music_artist', seedId: artistId }),
  }

  const run = (mode: ArtistPlayMode, verb: Verb) => verbs[verb](mode.getIds())

  const openMore = (event: MouseEvent<HTMLButtonElement>) => openSheet({
    id: 'artist-play-modes',
    title: t('artist.more.title', { name }),
    options: [
      ...modes.map((mode) => ({ id: mode.key, label: t(MODE_LABELS[mode.key]), disabled: !mode.ids.length, chevron: true })),
      { id: 'house_mix', label: t('music-artist.play-actions.house-mix'), aside: mixes.house_mix.isPartyTime ? t('artist.mix.playing') : undefined },
      { id: 'undertow', label: t('music-artist.play-actions.undertow'), aside: mixes.undertow.isPartyTime ? t('artist.mix.playing') : undefined },
    ],
  }, (id) => {
    if (id === 'house_mix' || id === 'undertow') {
      mixes[id].press()
      return undefined
    }
    const mode = byKey[id as ArtistPlayModeKey]
    if (!mode) {
      return undefined
    }
    return {
      spec: {
        id: 'artist-play-verbs',
        title: t(MODE_LABELS[mode.key]),
        options: [
          { id: 'play', label: t('music-artist.play-actions.play') },
          { id: 'playNext', label: t('music-artist.play-actions.play-next') },
          { id: 'addToQueue', label: t('music-artist.play-actions.add-to-queue') },
        ],
      },
      onPick: (verb: string) => {
        run(mode, verb as Verb)
      },
    }
  }, event)

  return (
    <div className="flex flex-wrap items-center gap-xs" data-testid="artist-play-modes">
      <Button intent="primary" size="md" disabled={!byKey.play.ids.length} onClick={() => run(byKey.play, 'play')} data-testid="artist-play">
        <Icon icon={PlayIcon} />
        {t('artist.play')}
      </Button>
      <Button intent="secondary" size="md" disabled={!byKey['true-shuffle'].ids.length} onClick={() => run(byKey['true-shuffle'], 'play')} data-testid="artist-shuffle">
        {t('artist.shuffle')}
      </Button>
      <Button intent="secondary" size="md" aria-label={t('artist.more')} title={t('artist.more')} aria-haspopup="dialog" onClick={openMore} data-testid="artist-more" className="self-stretch">
        <Icon icon={DotsThreeIcon} />
      </Button>
    </div>
  )
}
