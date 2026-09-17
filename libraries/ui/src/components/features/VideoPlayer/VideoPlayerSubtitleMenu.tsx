import { useEffect, useRef, useState } from 'react'
import clsx from 'clsx'

import { useAppDispatch } from '../../../hooks/useAppDispatch'
import { useAppSelector } from '../../../hooks/useAppSelector'
import { useStrings } from '../../../hooks/useStrings'
import { videoPlayerActions, videoPlayerSelectors } from '../../../store/slices/videoPlayer'

import i18n from './i18n'

/* The subtitle picker. Media Chrome's own captions menu only knows about tracks the element has,
   which would hide every embedded track the server cannot extract yet; those are the ones a viewer
   is most likely to go looking for, so the menu is ours and lists them greyed out. */
const VideoPlayerSubtitleMenu = () => {
  const t = useStrings(i18n)
  const dispatch = useAppDispatch()
  const external = useAppSelector(videoPlayerSelectors.externalSubtitles)
  const embedded = useAppSelector(videoPlayerSelectors.embeddedSubtitles)
  const selectedSubtitleId = useAppSelector(videoPlayerSelectors.selectedSubtitleId)
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  // Any click that is not in the menu closes it, which is what every other menu in the app does
  useEffect(() => {
    if (!open) {
      return
    }

    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false)
      }
    }

    document.addEventListener('pointerdown', onPointerDown)

    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open])

  if (!external.length && !embedded.length) {
    return null
  }

  // Selecting a track is a command like any other; the element follows the store afterwards
  const select = (id: string | null) => {
    dispatch(videoPlayerActions.selectSubtitle(id))
    setOpen(false)
  }

  const flags = (track: { isForced?: boolean, isHearingImpaired?: boolean }) => [
    track.isForced ? t('subtitles.forced') : null,
    track.isHearingImpaired ? t('subtitles.hearing-impaired') : null,
  ].filter(Boolean).join(' · ')

  return (
    <div className="video-player-subtitle-menu" ref={rootRef}>
      {open && (
        <div className="menu" role="menu">
          <button
            type="button"
            role="menuitemradio"
            aria-checked={!selectedSubtitleId}
            className={clsx('menu-item', { selected: !selectedSubtitleId })}
            onClick={() => select(null)}
          >
            {t('subtitles.off')}
          </button>

          {!!external.length && <p className="menu-group">{t('subtitles.external')}</p>}
          {external.map((track) => (
            <button
              key={track.id}
              type="button"
              role="menuitemradio"
              aria-checked={selectedSubtitleId === track.id}
              className={clsx('menu-item', { selected: selectedSubtitleId === track.id })}
              onClick={() => select(track.id)}
            >
              <span className="label">{track.label}</span>
              {!!flags(track) && <span className="flags">{flags(track)}</span>}
            </button>
          ))}

          {!!embedded.length && <p className="menu-group">{t('subtitles.embedded')}</p>}
          {embedded.map((track) => (
            <button key={track.id} type="button" className="menu-item" disabled title={t('subtitles.embedded.hint')}>
              <span className="label">{track.label}</span>
              <span className="flags">{flags(track) || t('subtitles.embedded.hint')}</span>
            </button>
          ))}
        </div>
      )}

      <button
        type="button"
        className={clsx('menu-toggle', { active: !!selectedSubtitleId })}
        title={t('controls.subtitles')}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((was) => !was)}
      >
        <i className="fas fa-closed-captioning" />
      </button>
    </div>
  )
}

export default VideoPlayerSubtitleMenu
