import { useMemo } from 'react'

import type { DiskMapBlock } from '@cardinalapps/ui/src/components/interaction/DiskMap/layout'
import type { ReleaseCover } from '@cardinalapps/ui/src/hooks/useReleaseCovers'
import { secondsToMMSS } from '@cardinalapps/ui/src/lib/formatting/time'
import useAppUrl from '@cardinalapps/ui/src/hooks/useAppUrl'
import type { MusicArtistTrackFileType } from '@cardinalapps/ui/src/store/apis/musicArtists'
import type { MusicTrackType } from '@cardinalapps/ui/src/store/apis/musicTracks'

import { discographyTracks, type DiscographyEntry } from './discography'

import i18n from './i18n.json'

type ArtistDiskMapInput = {
  files: MusicArtistTrackFileType[] | undefined,
  /** Newest release first. */
  discography: DiscographyEntry[],
  releaseCovers: Record<string, ReleaseCover>,
  lang: string,
}

/**
 * The artist's DiskMap: a block per file, banded by release, with the covers and routes its hover
 * card and clicks use. The palette is the page's to choose, one colour per entry of
 * `chronological`.
 */
export const useArtistDiskMap = ({ files, discography, releaseCovers, lang }: ArtistDiskMapInput) => {
  const appUrl = useAppUrl()

  /*
    The map reads like a defragmenter: oldest release first, so the discography grows from the
    top-left corner the way files land on a disk.
  */
  const chronological = useMemo(() => [...discography].reverse(), [discography])

  const blocks = useMemo((): DiskMapBlock[] => {
    if (!files?.length) {
      return []
    }

    const tracksById = new Map(
      discographyTracks(discography).map((track) => [track.musicTrackId, track as MusicTrackType]),
    )

    const filesByRelease = new Map<string, MusicArtistTrackFileType[]>()
    for (const file of files) {
      const key = file.musicReleaseId ?? ''
      if (!filesByRelease.has(key)) {
        filesByRelease.set(key, [])
      }
      filesByRelease.get(key).push(file)
    }

    const groups = chronological.map((entry) => ({
      groupId: entry.musicReleaseId,
      groupLabel: entry.title,
      files: filesByRelease.get(entry.musicReleaseId) ?? [],
    }))

    // Loose files that belong to no release still occupy disk, so they get a band of their own
    const looseFiles = filesByRelease.get('') ?? []
    if (looseFiles.length) {
      groups.push({
        groupId: '',
        groupLabel: i18n['music-artist.disk-map.loose-tracks'][lang],
        files: looseFiles,
      })
    }

    return groups.flatMap((group) => group.files.map((file) => {
      const track = tracksById.get(file.musicTrackId)
      const extension = file.extension.toUpperCase()
      // The track's own bitrate, which the file reports; nothing here judges what it means
      const kbps = track?.bitrate
        ? i18n['music-artist.meta.kbps'][lang].replace('{kbps}', String(Math.round(Number(track.bitrate) / 1000)))
        : null

      return {
        id: file.musicTrackId,
        groupId: group.groupId,
        groupLabel: group.groupLabel,
        label: file.title ?? track?.title,
        bytes: file.bytes,
        details: [
          track?.duration ? secondsToMMSS(Number(track.duration)) : null,
          kbps ? `${extension} ${kbps}` : extension,
        ].filter(Boolean),
      }
    }))
  }, [files, chronological, discography, lang])

  const groupImages = useMemo(() => Object.fromEntries(
    Object.entries(releaseCovers).map(([musicReleaseId, cover]) => [musicReleaseId, cover.src]),
  ), [releaseCovers])

  const groupLinks = useMemo(() => Object.fromEntries(
    discography.map((entry) => [
      entry.musicReleaseId,
      appUrl('release', { params: { ':id': entry.musicReleaseId } }),
    ]),
  ), [discography, appUrl])

  return { blocks, chronological, groupImages, groupLinks }
}
