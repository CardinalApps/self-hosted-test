import { useSelector } from 'react-redux'

import ExternalLinks from '@cardinalapps/ui/src/components/interaction/ExternalLinks'
import List from '@cardinalapps/ui/src/components/interaction/List'
import Tags, { type TagProps } from '@cardinalapps/ui/src/components/interaction/Tags'
import { settingsSelectors } from '@cardinalapps/ui/src/store/slices/settings'
import type { MusicArtistType } from '@cardinalapps/ui/src/store/apis/musicArtists'
import type { MusicTrackType } from '@cardinalapps/ui/src/store/apis/musicTracks'

import {
  collectionRows,
  keyStats,
  listeningRows,
  UNKNOWN,
  type ArtistFormat,
  type KeyStat,
  type MetaRow,
} from './artistMeta'

import i18n from './i18n.json'

type ArtistMetaProps = {
  artist: MusicArtistType,
  tracks: MusicTrackType[],
  /** Draws shimmer bars in place of the values while the summary is on its way. */
  loading?: boolean,
}

/**
 * The artist's numbers in one scrolling column: what the collection holds, what
 * it costs on disk, and what the current user has done with it.
 */
function ArtistMeta({
  artist,
  tracks,
  loading = false,
}: ArtistMetaProps) {
  const { lang } = useSelector(settingsSelectors.current)
  const summary = artist?.summary

  const t = (key: keyof typeof i18n) => i18n[key][lang]
  const template: ArtistFormat = (key, values = {}) => (
    Object.entries(values).reduce((text, [name, value]) => text.replace(`{${name}}`, String(value)), t(key))
  )

  const statIcons: Record<KeyStat['kind'], string> = {
    releases: 'fas fa-compact-disc',
    tracks: 'fas fa-file-audio',
    genres: 'fas fa-tags',
    size: 'fas fa-hdd',
  }

  const stats: TagProps[] = keyStats(summary, template).map((stat) => ({ icon: statIcons[stat.kind], label: stat.label }))
  const collection = collectionRows(artist, template, lang)
  const yourListening = listeningRows(artist, tracks, template)

  const toListItems = (rows: MetaRow[]) => rows.map((row) => ({
    label: (
      <>
        <strong>{t(row.labelKey)}</strong>
        {loading
          ? <span className="meta-value-skeleton" />
          : <span>{row.value || UNKNOWN}</span>}
      </>
    ),
    title: t(row.labelKey),
  }))

  return (
    <div className="artist-meta-pane">
      <div className="artist-meta-row">
        <Tags tags={stats} />
        <ExternalLinks ids={{ musicbrainzArtistId: summary?.musicbrainzArtistId }} />
      </div>

      <div className="artist-meta">
        <div className="artist-meta-cols">
          <div className="artist-meta-col">
            <p className="meta-section-title">{t('music-artist.meta.collection')}</p>
            <List className="artist-meta-list" layout="compact" items={toListItems(collection)} />
          </div>

          <div className="artist-meta-col">
            <p className="meta-section-title">{t('music-artist.meta.listening')}</p>
            <List className="artist-meta-list" layout="compact" items={toListItems(yourListening)} />
          </div>
        </div>
      </div>
    </div>
  )
}

export default ArtistMeta
