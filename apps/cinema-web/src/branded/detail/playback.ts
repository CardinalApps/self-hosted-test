import { useCallback } from 'react'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import type { CinemaResumeState, CinemaVersion, CinemaVideoDetail } from '@cardinalapps/ui/src/store/types/cinema'

import useCinemaPlayback from '../../hooks/useCinemaPlayback'
import useHydratedPlayback from '../../hooks/useHydratedPlayback'
import { versionToPlayables } from '../../lib/cinemaSources'
import type { CinemaMediaKind } from '../../lib/cinemaSources'

import type { RunItem } from './episodes'
import { extraKind } from './format'
import strings from './i18n'
import { resumes } from './versions'

export type VersionPlay = {
  kind: CinemaMediaKind,
  title: string,
  subtitle?: string,
  poster?: string,
  // Null plays from the top: Start over.
  resume: CinemaResumeState | null,
}

/*
  How a title page plays, over the video store's play helpers: a version's parts from the one it
  resumes in, an extra, or a run of episodes.
*/
export const useDetailPlayback = () => {
  const t = useStrings(strings)
  const play = useCinemaPlayback()
  const playHydrated = useHydratedPlayback()

  const playVersion = useCallback((version: CinemaVersion | undefined, context: VersionPlay) => {
    if (!version?.parts.length) {
      return false
    }
    const many = version.parts.length > 1
    const playables = versionToPlayables(version, context).map((playable, index) => (
      !many ? playable
        : context.kind === 'movie'
          ? { ...playable, title: t('detail.part-title', { title: playable.title, part: index + 1 }) }
          : { ...playable, subtitle: t('detail.part-title', { title: playable.subtitle ?? '', part: index + 1 }) }
    ))
    const resume = context.resume
    const start = resumes(resume) ? Math.max(0, version.parts.findIndex((part) => part.videoId === resume.videoId)) : 0
    void play(playables, start)

    return true
  }, [play, t])

  const playExtra = useCallback((extra: CinemaVideoDetail, ofShow: boolean) => {
    void play([{
      kind: ofShow ? 'episode' : 'movie',
      part: extra,
      title: extra.extraTitle || extra.fileName,
      subtitle: extraKind(extra.extraType) || undefined,
    }])
  }, [play])

  const playRun = useCallback((run: RunItem[]) => {
    if (!run.length) {
      return false
    }
    void playHydrated(run.map((item) => ({ ...item, kind: 'episode' as const })))

    return true
  }, [playHydrated])

  return { playVersion, playExtra, playRun }
}
