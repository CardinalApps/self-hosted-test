import type { ReactNode } from 'react'
import { CaretLeftIcon, CaretRightIcon, Icon } from '@cardinalapps/branding/icon'

import { useStrings } from '../../../../hooks/useStrings'
import { useReleaseCover } from '../../../../hooks/useReleaseCover'
import { cn } from '../../../forms/recipes'
import { MusicNoteIcon } from '../../../shell/Glyphs'
import { focusRing } from '../../../shell/Layout'
import { usePlayerPaging, usePlayerStatus } from '../hooks'
import { PlayerButton } from '../PlayerButton'
import strings from '../PlayerBar/i18n'

const Opener = ({ onOpen, opened, label, children }: { onOpen?: () => void, opened: boolean, label: string, children: ReactNode }) => (
  onOpen
    ? (
      <button
        type="button"
        aria-label={label}
        aria-expanded={opened}
        onClick={onOpen}
        data-testid="player-open-sidebar"
        className={`flex min-w-0 cursor-pointer items-center gap-xs border-0 bg-transparent p-0 text-start ${focusRing}`}
      >
        {children}
      </button>
    )
    : <div className="flex min-w-0 items-center gap-xs">{children}</div>
)

export type NowPlayingProps = {
  playerId: string,
  // Hands back the player to show instead, when the arrows page through several.
  onSwitchPlayer?: (playerId: string) => void,
  // Pressing the cover or the title: shows or hides the playback sidebar, which `opened` says is open.
  onOpen?: () => void,
  opened?: boolean,
  className?: string,
}

/*
  The cover, the title and the artists of what the player holds, which open the playback sidebar
  when pressed (on a phone, the way to the queue). With more than one player, two quiet arrows
  page through them.
*/
export const NowPlaying = ({ playerId, onSwitchPlayer, onOpen, opened = false, className }: NowPlayingProps) => {
  const t = useStrings(strings)
  const { track } = usePlayerStatus(playerId)
  const [cover] = useReleaseCover(track?.release?.id, 'small_nocrop')
  const paging = usePlayerPaging(playerId, onSwitchPlayer)
  const artists = track?.artists?.map((artist) => artist.name).join(', ') ?? ''

  return (
    <div data-testid="player-now-playing" className={cn('flex min-w-0 items-center gap-xs', className)}>
      <Opener onOpen={onOpen} label={t(opened ? 'player-bar.close' : 'player-bar.open', { title: track?.title ?? '' })} opened={opened}>
        {cover
          ? <img src={cover} alt="" data-testid="player-artwork" className="aspect-square size-[3rem] shrink-0 object-cover" />
          : (
            <span data-testid="player-artwork" role={onOpen ? undefined : 'img'} aria-label={onOpen ? undefined : t('player-bar.no-artwork')} className="flex aspect-square size-[3rem] shrink-0 items-center justify-center bg-surface-hover text-[1.25rem] text-text-soft">
              <Icon icon={MusicNoteIcon} />
            </span>
          )}
        <span className="flex min-w-0 flex-col">
          <span data-testid="player-title" title={track?.title} className="truncate font-text text-(length:--cb-type-body-s-font-size) leading-[1.3] font-semibold text-text">
            {track?.title ?? ' '}
          </span>
          <span data-testid="player-artist" title={artists} className="truncate font-text text-(length:--cb-type-body-s-font-size) leading-[1.3] text-text-soft">
            {artists || ' '}
          </span>
        </span>
      </Opener>
      {paging.canPage && (
        <div className="flex shrink-0 items-center" role="group" aria-label={t('player-bar.players.position', { index: paging.index + 1, count: paging.count })}>
          <PlayerButton icon={CaretLeftIcon} label={t('player-bar.players.previous')} onClick={paging.previous} data-testid="player-previous-player" size="s" />
          <PlayerButton icon={CaretRightIcon} label={t('player-bar.players.next')} onClick={paging.next} data-testid="player-next-player" size="s" />
        </div>
      )}
    </div>
  )
}
