import type { Dispatch, SetStateAction } from 'react'
import { OptionsSheet } from '@cardinalapps/ui/forms/OptionsSheet'
import type { Choice } from '@cardinalapps/ui/forms/ChoiceList'
import { formatRate, timecode } from '@cardinalapps/ui/players/PlayerChrome'
import { getMode, MODE_DEV } from '@cardinalapps/ui/src/lib/env/mode'
import { useAppDispatch } from '@cardinalapps/ui/src/hooks/useAppDispatch'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import { useGetMovieQuery } from '@cardinalapps/ui/src/store/apis/cinemaMovies'
import { videoActions } from '@cardinalapps/ui/src/store/slices/video'
import { DEFAULT_PLAYBACK_RATES } from '@cardinalapps/ui/src/store/slices/video/constants'
import type { VideoPlayerState } from '@cardinalapps/ui/src/store/slices/video'

import { audioLabel, chapterLabel, IMAGE_SUBTITLES, languageName, trackLabel } from './labels'
import { playMeta } from './runMeta'
import strings from './i18n'

export type SheetId = 'player' | 'player-audio' | 'player-subtitles' | 'player-speed' | 'player-chapters' | 'player-version'

type PlayerOptionsProps = {
  player: VideoPlayerState,
  sheet: SheetId | null,
  onSheet: Dispatch<SetStateAction<SheetId | null>>,
  // Where the popout is drawn: inside the player, over the app's header.
  container: HTMLElement | null,
  // The Options button.
  anchor: HTMLElement | null,
  position: number,
  onVersion: (versionIndex: number) => void,
}

/*
  The TV's Options menu and the choices it opens in its place: Audio, Subtitles, Speed (the legacy
  web player's), Chapters and Version, and Diagnostics in development. The web plays files as they are (no conversion line), and the browser
  plays a file's default audio track only.
*/
const PlayerOptions = ({ player, sheet, onSheet, container, anchor, position, onVersion }: PlayerOptionsProps) => {
  const t = useStrings(strings)
  const dispatch = useAppDispatch()
  const source = player.sources[player.currentIndex]
  const meta = playMeta(source?.videoId)
  const streams = meta?.part.video?.streams ?? []
  const audio = streams.filter((stream) => stream.kind === 'audio')
  const playing = audio.find((stream) => stream.isDefault) ?? audio[0]
  const chapters = [...(source?.chapters ?? [])].sort((a, b) => a.startMs - b.startMs)
  const movie = meta?.movie
  const { data: movieDetail } = useGetMovieQuery({ id: movie?.movieId ?? '' }, { skip: sheet !== 'player-version' || !movie })

  if (!source || !sheet) {
    return null
  }

  const subtitleChoices: Choice[] = [
    { id: 'off', label: t('options.off') },
    ...source.subtitles.map((track): Choice => {
      const stream = track.id.startsWith('stream:') ? streams.find((each) => `stream:${each.streamIndex}` === track.id) : undefined
      const image = stream ? IMAGE_SUBTITLES[stream.codec?.toLowerCase()] : undefined
      const selectable = track.kind === 'external' && !!track.src
      const disabledReason = image
        ? t('options.subtitles.image', { format: image })
        : stream ? t('options.subtitles.embedded') : t('options.subtitles.file')

      return {
        id: track.id,
        label: trackLabel(t, track),
        detail: selectable ? stream?.title ?? track.id.replace(/^file:/, '') : disabledReason,
        disabled: !selectable,
      }
    }),
  ]
  const subtitleNow = source.subtitles.find((track) => track.id === player.selectedSubtitleId)

  const speedLabel = (rate: number) => (rate === 1 ? t('options.speed.normal') : formatRate(rate))

  const chapterNow = chapters.reduce((at, chapter, index) => (chapter.startMs <= position * 1000 ? index : at), 0)

  const specs: Record<SheetId, () => { title: string, options: Choice[], selectedId?: string, pick: (id: string) => boolean | void }> = {
    'player': () => ({
      title: t('options.title'),
      options: [
        ...(audio.length ? [{ id: 'audio', label: t('options.audio'), detail: playing ? `${languageName(t, playing.language)} · ${audioLabel(t, playing)}` : undefined, chevron: true }] : []),
        { id: 'subtitles', label: t('options.subtitles'), detail: subtitleNow ? trackLabel(t, subtitleNow) : t('options.off'), chevron: true },
        { id: 'speed', label: t('options.speed'), detail: speedLabel(player.rate), chevron: true },
        ...(chapters.length ? [{ id: 'chapters', label: t('options.chapters'), detail: t('options.chapters.count', { n: chapters.length }), chevron: true }] : []),
        ...(movie ? [{ id: 'version', label: t('options.version'), chevron: true }] : []),
        ...(player.stream ? [{ id: 'conversion', label: t(`options.conversion.${player.stream.method}`), detail: player.stream.reason, disabled: true }] : []),
        ...(getMode() === MODE_DEV ? [{ id: 'diagnostics', label: t('options.diagnostics'), detail: [player.stream?.method ?? 'direct', source.mimeType, source.codecString].filter(Boolean).join(' · '), disabled: true }] : []),
      ],
      pick: (id) => {
        onSheet(`player-${id}` as SheetId)
        return true
      },
    }),
    'player-audio': () => ({
      title: t('options.audio'),
      selectedId: playing ? String(playing.streamIndex) : undefined,
      options: audio.map((stream) => ({
        id: String(stream.streamIndex),
        label: languageName(t, stream.language),
        detail: [audioLabel(t, stream), stream.title, stream === playing ? null : t('options.audio.default-only')].filter(Boolean).join(' · '),
        disabled: stream !== playing,
      })),
      pick: () => {},
    }),
    'player-subtitles': () => ({
      title: t('options.subtitles'),
      selectedId: player.selectedSubtitleId ?? 'off',
      options: subtitleChoices,
      pick: (id) => {
        dispatch(videoActions.selectSubtitle({ playerId: player.id, subtitleId: id === 'off' ? null : id }))
      },
    }),
    'player-speed': () => ({
      title: t('options.speed'),
      selectedId: String(player.rate),
      options: DEFAULT_PLAYBACK_RATES.map((rate) => ({ id: String(rate), label: speedLabel(rate) })),
      pick: (id) => {
        dispatch(videoActions.setRate({ playerId: player.id, rate: Number(id) }))
      },
    }),
    'player-chapters': () => ({
      title: t('options.chapters'),
      selectedId: String(chapterNow),
      options: chapters.map((chapter, index) => ({
        id: String(index),
        label: chapterLabel(t, chapter.title, index + 1),
        detail: timecode(chapter.startMs / 1000),
      })),
      pick: (id) => {
        const chapter = chapters[Number(id)]

        if (chapter) {
          dispatch(videoActions.seekTo({ playerId: player.id, seconds: chapter.startMs / 1000 }))
        }
      },
    }),
    'player-version': () => ({
      title: t('options.version'),
      selectedId: String(movie?.versionIndex ?? 0),
      options: (movieDetail?.versions ?? []).map((version, index) => ({
        id: String(index),
        label: [version.edition, version.versionLabel].filter(Boolean).join(' · ') || t('options.version.original'),
        detail: version.durationSeconds ? timecode(version.durationSeconds) : undefined,
        disabled: !version.parts?.length,
      })),
      pick: (id) => {
        if (Number(id) !== movie?.versionIndex) {
          onVersion(Number(id))
        }
      },
    }),
  }

  const spec = specs[sheet]()

  return (
    <OptionsSheet
      id={sheet}
      open
      title={spec.title}
      options={spec.options}
      selectedId={spec.selectedId}
      container={container}
      anchor={anchor}
      onPick={spec.pick}
      onBack={sheet === 'player' ? undefined : () => onSheet('player')}
      onClose={() => onSheet(null)}
    />
  )
}

export default PlayerOptions
