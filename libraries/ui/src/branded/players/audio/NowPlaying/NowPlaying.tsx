import { CaretLeftIcon, CaretRightIcon, Icon } from '@cardinalapps/branding/icon'

import { useStrings } from '../../../../hooks/useStrings'
import { useReleaseCover } from '../../../../hooks/useReleaseCover'
import { cn } from '../../../forms/recipes'
import { MusicNoteIcon } from '../../../shell/Glyphs'
import { usePlayerPaging, usePlayerStatus } from '../hooks'
import { PlayerButton } from '../PlayerButton'
import strings from '../PlayerBar/i18n'

export type NowPlayingProps = {
  playerId: string,
  // Hands back the player to show instead, when the arrows page through several.
  onSwitchPlayer?: (playerId: string) => void,
  className?: string,
}

/*
  The cover, the title and the artists of what the player holds. With more than one player, two
  quiet arrows page through them.
*/
export const NowPlaying = ({ playerId, onSwitchPlayer, className }: NowPlayingProps) => {
  const t = useStrings(strings)
  const { track } = usePlayerStatus(playerId)
  const [cover] = useReleaseCover(track?.release?.id, 'small_nocrop')
  const paging = usePlayerPaging(playerId, onSwitchPlayer)
  const artists = track?.artists?.map((artist) => artist.name).join(', ') ?? ''

  return (
    <div data-testid="player-now-playing" className={cn('flex min-w-0 items-center gap-xs', className)}>
      {cover
        ? <img src={cover} alt="" data-testid="player-artwork" className="aspect-square size-[3rem] shrink-0 object-cover" />
        : (
          <span data-testid="player-artwork" role="img" aria-label={t('player-bar.no-artwork')} className="flex aspect-square size-[3rem] shrink-0 items-center justify-center bg-surface-hover text-[1.25rem] text-text-soft">
            <Icon icon={MusicNoteIcon} />
          </span>
        )}
      <div className="flex min-w-0 flex-col">
        <p data-testid="player-title" title={track?.title} className="m-0 truncate font-text text-(length:--cb-type-body-s-font-size) leading-[1.3] font-semibold text-text">
          {track?.title ?? ' '}
        </p>
        <p data-testid="player-artist" title={artists} className="m-0 truncate font-text text-(length:--cb-type-body-s-font-size) leading-[1.3] text-text-soft">
          {artists || ' '}
        </p>
      </div>
      {paging.canPage && (
        <div className="flex shrink-0 items-center" role="group" aria-label={t('player-bar.players.position', { index: paging.index + 1, count: paging.count })}>
          <PlayerButton icon={CaretLeftIcon} label={t('player-bar.players.previous')} onClick={paging.previous} data-testid="player-previous-player" size="s" />
          <PlayerButton icon={CaretRightIcon} label={t('player-bar.players.next')} onClick={paging.next} data-testid="player-next-player" size="s" />
        </div>
      )}
    </div>
  )
}
