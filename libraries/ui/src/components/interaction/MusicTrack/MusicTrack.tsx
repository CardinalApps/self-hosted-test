import { useContext, type PropsWithChildren } from 'react'
import { useSelector } from 'react-redux'
import clsx from 'clsx'

import MusicPlaybackButton from '../MusicPlaybackButton'
import Ratings from '../Ratings'

import { settingsSelectors } from '../../../store/slices/settings'
import { RouterContext } from '../../../context/router'
import { useReleaseCover } from '../../../hooks/useReleaseCover'

import { useTrackPlayback } from './useTrackPlayback'
import { useTrackRating } from './useTrackRating'

import i18n from './i18n'

import './MusicTrack.css'
import { pluralize } from '../../../lib/formatting/text'

type MusicTrackProps = {
  musicTrackId?: string,
  trackNumber?: number,
  trackTitle?: string,
  releaseTitle?: string,
  releaseId?: number,
  releaseLink?: string,
  artistName?: string,
  artistLink?: string,
  duration?: string,
  plays?: number,
  rating?: number | null,
  hasArtwork?: boolean,
  canRate?: boolean,
  // Glass only reads true above an animated background (e.g. the playback sidebar), so
  // callers opt in rather than this following the global glass setting on its own.
  glass?: boolean,
  // The full set of track IDs this track's play button represents, in queue order
  // (e.g. this track plus the rest of the album from this position forward).
  // Defaults to just this track. Passed straight through to MusicPlaybackButton.
  musicTrackIds?: string[],
  // Passed straight through to MusicPlaybackButton
  onPlayClick?: () => void,
}

const MusicTrack = ({
  musicTrackId,
  trackNumber,
  trackTitle,
  releaseTitle,
  releaseId,
  releaseLink,
  artistName,
  artistLink,
  duration,
  plays,
  rating,
  hasArtwork = true,
  canRate = true,
  glass = false,
  musicTrackIds,
  onPlayClick,
}: PropsWithChildren<MusicTrackProps>) => {
  const { Link } = useContext(RouterContext)
  const { lang } = useSelector(settingsSelectors.current)
  const [artwork] = useReleaseCover(hasArtwork ? releaseId : null)
  const { onDoubleClick: handleDoubleClick } = useTrackPlayback({ ids: musicTrackIds, idToPlay: musicTrackId })
  const { rating: localRating, change: handleRatingChange, maxRating } = useTrackRating(musicTrackId, rating)

  return (
    <div className={clsx('music-track', glass && 'glass')} onDoubleClick={handleDoubleClick}>
      <div className="col music-track-play-pause">
        <MusicPlaybackButton musicTrackIds={musicTrackIds?.length ? musicTrackIds : [musicTrackId]} musicTrackIdToPlay={musicTrackId} onPlayClick={onPlayClick} />
      </div>
      {!!trackNumber && <p className="col music-track-number">{trackNumber}.</p>}
      <div className={clsx('col music-track-info', !releaseTitle && !artistName && 'no-meta')}>
        {!!trackTitle && <p className="music-track-title">{trackTitle}</p>}
        {!!(releaseTitle || artistName) &&
          <div className="music-release">
            {!!releaseTitle &&
              <p className="music-release-title">
                {Link && releaseLink
                  ? <Link to={releaseLink}>{releaseTitle}</Link>
                  : releaseTitle
                }
              </p>
            }
            {!!artistName &&
              <p className="music-release-artist">
                <span className="sep">—</span>
                {Link && artistLink
                  ? <Link to={artistLink}>{artistName}</Link>
                  : artistName
                }
              </p>
            }
          </div>
        }
      </div>
      {!!duration && <p className="col music-track-duration">{duration}</p>}
      {typeof plays !== 'undefined' && (
        <p
          className="col music-track-plays"
          title={pluralize(plays, i18n['playcount.title.singular'][lang], i18n['playcount.title.plural'][lang]).replace('{num}', plays)}
        >
          <span>{plays}</span>
        </p>
      )}
      {!!canRate &&
        <div className="col music-track-rating">
          <Ratings
            rating={localRating}
            maxRating={maxRating}
            onChange={handleRatingChange}
          />
        </div>
      }
      {!!artwork &&
        <div className="col music-track-artwork">
          <img src={artwork} />
        </div>
      }
    </div>
  )
}

export default MusicTrack
