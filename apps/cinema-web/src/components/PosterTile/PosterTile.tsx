import { useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import clsx from 'clsx'

import Icon from '@cardinalapps/ui/src/components/typography/Icon'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'

import i18n from './i18n.json'

import './styles.css'

export type PosterTileProps = {
  title: string,
  subtitle?: string,
  // One image, or candidates in order of preference, each tried when the one before it fails to load
  artworkSrc?: string | string[],
  to?: string,
  // 0..1; draws the resume bar across the foot of the poster
  progress?: number,
  watched?: boolean,
  // Marks a tile the browser cannot decode, so nobody presses play to find out
  unplayable?: boolean,
  wide?: boolean,
  // Explicit, because a tile sits in a flex row that would otherwise stretch it
  width?: number,
  testId?: string,
  badge?: ReactNode,
  onPlay?: () => void,
}

/**
 * One item in a Cinema grid or shelf: its artwork, what it is, how far through it you are, and a
 * play button over the art. The Cinema counterpart of MusicRelease, which is too album-shaped to
 * reuse: no artist line, a 2:3 poster rather than a square, and a resume bar.
 */
const PosterTile = ({
  title,
  subtitle,
  artworkSrc,
  to,
  progress,
  watched,
  unplayable,
  wide = false,
  width = 200,
  testId = 'poster-tile',
  badge,
  onPlay,
}: PosterTileProps) => {
  const t = useStrings(i18n)
  const candidates = (Array.isArray(artworkSrc) ? artworkSrc : [artworkSrc]).filter(Boolean)
  const [failedCount, setFailedCount] = useState(0)
  const currentArtwork = candidates[failedCount]

  const art = (
    <div className="poster-tile-art">
      {currentArtwork
        ? <img key={currentArtwork} src={currentArtwork} alt="" loading="lazy" onError={() => setFailedCount((count) => count + 1)} />
        : <div className="poster-tile-placeholder"><Icon fa={wide ? 'fas fa-tv' : 'fas fa-film'} hoverType={null} /></div>
      }

      {!!watched && (
        <span className="poster-tile-watched" title={t('watched')}>
          <Icon fa="fas fa-check" hoverType={null} />
        </span>
      )}

      {!!unplayable && (
        <span className="poster-tile-unplayable" title={t('unplayable')} data-testid={`${testId}-unplayable`}>
          <Icon fa="fas fa-exclamation-triangle" hoverType={null} />
        </span>
      )}

      {!!badge && <span className="poster-tile-badge">{badge}</span>}

      {!!onPlay && (
        <button
          type="button"
          className="poster-tile-play"
          title={t('play')}
          data-testid={`${testId}-play`}
          onClick={(event) => {
            event.preventDefault()
            onPlay()
          }}
        >
          <Icon fa="fas fa-play" hoverType={null} />
        </button>
      )}

      {typeof progress === 'number' && progress > 0 && (
        <span className="poster-tile-progress">
          <span className="bar" style={{ width: `${Math.min(100, Math.round(progress * 100))}%` }} />
        </span>
      )}
    </div>
  )

  return (
    <div className={clsx('poster-tile', wide && 'wide')} style={{ width, '--poster-tile-width': `${width}px` } as CSSProperties} data-testid={testId}>
      {to ? <Link to={to} className="poster-tile-link">{art}</Link> : art}

      <div className="poster-tile-meta">
        <p className="poster-tile-title" title={title}>
          {to ? <Link to={to}>{title}</Link> : title}
        </p>
        {!!subtitle && <p className="poster-tile-subtitle">{subtitle}</p>}
      </div>
    </div>
  )
}

export default PosterTile
