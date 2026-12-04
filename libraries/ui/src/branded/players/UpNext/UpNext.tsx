import { useId, useState } from 'react'
import { Button } from '@cardinalapps/branding/button'

import { useStrings } from '../../../hooks/useStrings'
import { cn } from '../../forms/recipes'
import { sansTitle } from '../../shell/Layout'
import { glass } from '../glass'

import strings from './i18n'

export type UpNextProps = {
  // Seconds until the next episode starts on its own.
  seconds: number,
  // The next episode's line: `S1E3 · The Lamp`.
  subtitle: string,
  // The next episode's still. Without one, or when it fails, the text takes the room.
  still?: string | null,
  onPlayNow: () => void,
  onPauseAfter: () => void,
  onKeepWatching: () => void,
  className?: string,
}

/*
  The TV's Up Next panel, near the end of an episode with another after it: the next one's still and
  line, a countdown, and its three answers, which the TV gave as key hints and the web gives as
  buttons. Play now plays the next one; Pause after this lets this one finish and stops at the start
  of the next; Keep watching lets this one finish and closes the player.
*/
export const UpNext = ({ seconds, subtitle, still, onPlayNow, onPauseAfter, onKeepWatching, className }: UpNextProps) => {
  const t = useStrings(strings)
  const heading = useId()
  const [failed, setFailed] = useState<string | null>(null)
  const showStill = Boolean(still) && failed !== still

  return (
    <section
      data-testid="up-next"
      aria-labelledby={heading}
      className={cn('pointer-events-auto flex w-full max-w-[42.5rem] flex-col gap-s rounded-dialog p-m', glass, className)}
    >
      <div className="flex min-w-0 gap-m">
        {showStill && still && (
          <img
            src={still}
            alt=""
            decoding="async"
            onError={() => setFailed(still)}
            className="aspect-media-wide w-2/5 shrink-0 self-start rounded-thumbnail object-cover max-sm:hidden"
          />
        )}
        <div className="flex min-w-0 flex-col gap-2xs">
          <p className="m-0 type-label font-bold uppercase tracking-[0.08em] text-label">{t('up-next.eyebrow')}</p>
          <h2 id={heading} className={`m-0 font-semibold text-text ${sansTitle}`}>{t('up-next.countdown', { seconds })}</h2>
          <p className="m-0 line-clamp-3 type-body text-text-body">{subtitle}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-xs">
        <Button intent="primary" size="sm" onClick={onPlayNow} data-testid="up-next-play-now">{t('up-next.play-now')}</Button>
        <Button intent="secondary" size="sm" onClick={onPauseAfter} data-testid="up-next-pause-after">{t('up-next.pause-after')}</Button>
        <Button intent="ghost" size="sm" onClick={onKeepWatching} data-testid="up-next-keep-watching">{t('up-next.keep-watching')}</Button>
      </div>
    </section>
  )
}
