import { useMemo } from 'react'
import type { MouseEvent } from 'react'
import { Button } from '@cardinalapps/branding/button'
import { DotsThreeIcon, Icon, PlayIcon } from '@cardinalapps/branding/icon'
import { useOptionsSheet } from '@cardinalapps/ui/forms/OptionsSheet'
import type { OptionsStep } from '@cardinalapps/ui/forms/OptionsSheet'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import type { MusicTrackType } from '@cardinalapps/ui/src/store/apis/musicTracks'

import { useReleaseResume } from '../../../pages/Release/useReleaseResume'
import { useDynamicQueueAction } from '../../hooks/useDynamicQueueAction'
import { favoriteIds, shuffle, topTrackIds, trackId, unheardIds } from '../../hooks/playModes'
import { useQueueVerbs } from '../../hooks/useQueueVerbs'
import strings from './i18n'

type ModeKey = 'play' | 'shuffle' | 'favorites' | 'unheard' | 'top-tracks' | 'resume'

type Mode = { key: ModeKey, ids: string[], getIds: () => string[] }

export type PlayActionsProps = {
  releaseId: string,
  title: string,
  // The release's tracks in play order: disc by disc, each by track number.
  orderedTracks: MusicTrackType[],
}

/*
  The legacy page's play modes and mixes, quieter: Play (the page's one red action) and Shuffle at
  rest; Resume, the other modes, House Mix, Encore and the queue verbs behind "more".
*/
export const PlayActions = ({ releaseId, title, orderedTracks }: PlayActionsProps) => {
  const t = useStrings(strings)
  const openSheet = useOptionsSheet()
  const verbs = useQueueVerbs()
  const houseMix = useDynamicQueueAction({ type: 'house_mix', seedType: 'music_release', seedId: releaseId })
  const encore = useDynamicQueueAction({ type: 'encore', seedType: 'music_release', seedId: releaseId })
  const resumeIds = useReleaseResume(releaseId, orderedTracks)

  const modes = useMemo<Mode[]>(() => {
    const ordered = orderedTracks.map(trackId)
    const favorites = favoriteIds(orderedTracks)
    const unheard = unheardIds(orderedTracks)
    const top = topTrackIds(orderedTracks)
    return [
      { key: 'play', ids: ordered, getIds: () => ordered },
      { key: 'shuffle', ids: ordered, getIds: () => shuffle(ordered) },
      { key: 'favorites', ids: favorites, getIds: () => favorites },
      { key: 'unheard', ids: unheard, getIds: () => unheard },
      { key: 'top-tracks', ids: top, getIds: () => top },
      { key: 'resume', ids: resumeIds, getIds: () => resumeIds },
    ]
  }, [orderedTracks, resumeIds])

  const mode = (key: ModeKey) => modes.find((m) => m.key === key) as Mode
  const modeLabel = (key: ModeKey) => t.dynamic(`release.mode.${key}`, key)

  // Which of the modes the queue verbs add: every mode, each disabled while it has no tracks.
  const verbStep = (verb: 'next' | 'end'): OptionsStep => ({
    spec: {
      id: verb === 'next' ? 'play-next' : 'add-to-queue',
      title: t(verb === 'next' ? 'release.play-next' : 'release.add-to-queue'),
      options: modes.map((m) => ({ id: m.key, label: modeLabel(m.key), disabled: !m.ids.length })),
    },
    onPick: (id) => {
      const ids = mode(id as ModeKey).getIds()
      if (verb === 'next') {
        verbs.playNext(ids)
      } else {
        verbs.addToQueue(ids)
      }
    },
  })

  const openMore = (event: MouseEvent<HTMLButtonElement>) => openSheet({
    id: 'release-play',
    title,
    options: [
      ...(['resume', 'favorites', 'unheard', 'top-tracks'] as const).map((key) => ({ id: key, label: modeLabel(key), disabled: !mode(key).ids.length })),
      { id: 'house-mix', label: t('release.mode.house-mix'), aside: houseMix.isPartyTime ? t('release.mode.playing') : undefined },
      { id: 'encore', label: t('release.mode.encore'), aside: encore.isPartyTime ? t('release.mode.playing') : undefined },
      { id: 'play-next', label: t('release.play-next'), chevron: true },
      { id: 'add-to-queue', label: t('release.add-to-queue'), chevron: true },
    ],
  }, (id) => {
    if (id === 'house-mix') {
      houseMix.press()
    } else if (id === 'encore') {
      encore.press()
    } else if (id === 'play-next') {
      return verbStep('next')
    } else if (id === 'add-to-queue') {
      return verbStep('end')
    } else {
      verbs.play(mode(id as ModeKey).getIds())
    }
    return undefined
  }, event)

  const hasTracks = orderedTracks.length > 0

  return (
    <div className="flex flex-wrap items-center justify-center gap-xs md:justify-start" data-testid="release-play-actions">
      <Button intent="primary" disabled={!hasTracks} onClick={() => verbs.play(mode('play').getIds())} data-testid="release-play">
        <Icon icon={PlayIcon} />
        {t('release.play')}
      </Button>
      <Button intent="secondary" disabled={!hasTracks} onClick={() => verbs.play(mode('shuffle').getIds())} data-testid="release-shuffle">
        {t('release.shuffle')}
      </Button>
      <Button intent="ghost" aria-label={t('release.more')} aria-haspopup="dialog" onClick={openMore} data-testid="release-more">
        <Icon icon={DotsThreeIcon} className="text-(length:--cb-type-heading-font-size)" />
      </Button>
    </div>
  )
}
