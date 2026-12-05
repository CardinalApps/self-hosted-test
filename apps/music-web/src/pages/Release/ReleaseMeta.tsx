import { useContext, useMemo } from "react"

import { RouterContext } from "@cardinalapps/ui/src/context/router"
import { MusicReleaseType } from "@cardinalapps/ui/src/store/apis/musicReleases"
import List from "@cardinalapps/ui/src/components/interaction/List"
import useAppUrl from '@cardinalapps/ui/src/hooks/useAppUrl'

import { releaseFacts, runtimeParts } from './releaseMeta'

type ReleaseMetaProps = {
  release: MusicReleaseType,
}

import i18n from './i18n.json'

const UNKNOWN = '—'

function ReleaseMeta({
  release,
}: ReleaseMetaProps) {
  const appUrl = useAppUrl()
  const { Link } = useContext(RouterContext)

  const facts = useMemo(() => releaseFacts(release), [release])

  // Formats total seconds as "1 hr 4 min" or "48 min"
  const formatRuntime = (seconds: number) => {
    const { hours, minutes } = runtimeParts(seconds)
    if (hours) {
      return i18n['music-release.meta.runtime.hours-minutes']['en']
        .replace('{h}', String(hours))
        .replace('{m}', String(minutes))
    }
    return i18n['music-release.meta.runtime.minutes']['en'].replace('{m}', String(minutes))
  }

  const artists = release?.artists || []
  const genres = release?.genres || []

  const { year, label, country, releaseType } = facts
  const releaseTypeLabel = releaseType
    ? (i18n as Record<string, Record<string, string>>)[`music-release.meta.type.${releaseType}`]?.['en'] || releaseType
    : null

  const { runtimeSeconds } = facts

  // Codec plus average bitrate, e.g. "FLAC · Lossless" or "MPEG 1 Layer 3 · 320 kbps"
  const quality = () => {
    const q = facts.quality
    if (!q) {
      return null
    }
    if (q.lossless) {
      return `${q.codec} · ${i18n['music-release.meta.quality.lossless']['en']}`
    }
    if (q.kbps === null) {
      return q.codec
    }
    return `${q.codec} · ${i18n['music-release.meta.quality.kbps']['en'].replace('{kbps}', String(q.kbps))}`
  }

  const addedAt = facts.addedAt ? facts.addedAt.toLocaleDateString() : null

  return (
    <div className="release-meta">
      <p className="meta-section-title">{i18n['music-release.meta.meta']['en']}</p>
      <div className="release-meta-cols">
        <List
          className="release-meta-list"
          layout="compact"
          items={[
            {
              label: <><strong>{i18n['music-release.meta.name']['en']}</strong> <span>{release?.title || UNKNOWN}</span></>,
              title: i18n['music-release.meta.name']['en'],
            },
            {
              label: (
                <>
                  <strong>{i18n['music-release.meta.artists']['en']}</strong>
                  <span className="release-meta-artists">
                    {artists.length
                      ? artists.map((artist, index) => (
                          <span key={artist.musicArtistId as string || index}>
                            {index > 0 && ', '}
                            {Link && artist.musicArtistId
                              ? <Link to={appUrl('artist', { params: { ':id': artist.musicArtistId as string } })}>{artist.name as string}</Link>
                              : artist.name as string
                            }
                          </span>
                        ))
                      : i18n['music-release.meta.artists.none']['en']
                    }
                  </span>
                </>
              ),
              title: i18n['music-release.meta.artists']['en'],
            },
            {
              label: <><strong>{i18n['music-release.meta.year']['en']}</strong> <span>{year ? String(year) : UNKNOWN}</span></>,
              title: i18n['music-release.meta.year']['en'],
            },
            {
              label: <><strong>{i18n['music-release.meta.type']['en']}</strong> <span>{releaseTypeLabel || UNKNOWN}</span></>,
              title: i18n['music-release.meta.type']['en'],
            },
            {
              label: (
                <>
                  <strong>{i18n['music-release.meta.genres']['en']}</strong>
                  <span>
                    {genres.length
                      ? genres.map((genre) => genre.name).join(', ')
                      : i18n['music-release.meta.genres.none']['en']
                    }
                  </span>
                </>
              ),
              title: i18n['music-release.meta.genres']['en'],
            },
            {
              label: <><strong>{i18n['music-release.meta.label']['en']}</strong> <span>{label ? String(label) : UNKNOWN}</span></>,
              title: i18n['music-release.meta.label']['en'],
            },
          ]}
        />
        <List
          className="release-meta-list"
          layout="compact"
          items={[
            {
              label: <><strong>{i18n['music-release.meta.tracks']['en']}</strong> <span>{release?.tracks?.length.toString() || '0'}</span></>,
              title: i18n['music-release.meta.tracks']['en'],
            },
            {
              label: <><strong>{i18n['music-release.meta.discs']['en']}</strong> <span>{facts.discs}</span></>,
              title: i18n['music-release.meta.discs']['en'],
            },
            {
              label: <><strong>{i18n['music-release.meta.runtime']['en']}</strong> <span>{runtimeSeconds ? formatRuntime(runtimeSeconds) : UNKNOWN}</span></>,
              title: i18n['music-release.meta.runtime']['en'],
            },
            {
              label: <><strong>{i18n['music-release.meta.quality']['en']}</strong> <span>{quality() || UNKNOWN}</span></>,
              title: i18n['music-release.meta.quality']['en'],
            },
            {
              label: <><strong>{i18n['music-release.meta.country']['en']}</strong> <span>{country ? String(country) : UNKNOWN}</span></>,
              title: i18n['music-release.meta.country']['en'],
            },
            {
              label: <><strong>{i18n['music-release.meta.added']['en']}</strong> <span>{addedAt || UNKNOWN}</span></>,
              title: i18n['music-release.meta.added']['en'],
            },
          ]}
        />
      </div>
    </div>
  )
}

export default ReleaseMeta
