import { useEffect, useRef, useState } from 'react'
import clsx from 'clsx'

export type VideoPlayerMenuItem = {
  id: string,
  label: string,
  detail?: string,
  selected?: boolean,
  disabled?: boolean,
  hint?: string,
}

type VideoPlayerMenuProps = {
  className?: string,
  title: string,
  // What the button shows: an icon class, or a short text readout like a playback speed
  icon?: string,
  text?: string,
  active?: boolean,
  items: VideoPlayerMenuItem[],
  onSelect: (id: string) => void,
}

/* A menu that opens above its button and stays inside the player, which is what keeps it on screen
   in fullscreen, where only the player's own subtree is drawn. The app's Popout lives in the page
   and would be left behind. */
const VideoPlayerMenu = ({ className, title, icon, text, active, items, onSelect }: VideoPlayerMenuProps) => {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) {
      return
    }

    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false)
      }
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        setOpen(false)
      }
    }

    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown, true)

    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown, true)
    }
  }, [open])

  return (
    <div className={clsx('video-player-menu', className)} ref={rootRef}>
      {open && (
        <div className="video-player-menu-list" role="menu">
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              role="menuitemradio"
              aria-checked={!!item.selected}
              className={clsx('video-player-menu-item', { selected: item.selected })}
              disabled={item.disabled}
              title={item.hint}
              onClick={() => {
                onSelect(item.id)
                setOpen(false)
              }}
            >
              <span className="label">{item.label}</span>
              {!!item.detail && <span className="detail">{item.detail}</span>}
            </button>
          ))}
        </div>
      )}

      <button
        type="button"
        className={clsx('video-player-button', { active })}
        title={title}
        aria-label={title}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((was) => !was)}
      >
        {icon ? <i className={icon} /> : <span className="video-player-button-text">{text}</span>}
      </button>
    </div>
  )
}

export default VideoPlayerMenu
