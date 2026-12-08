import { matchPath } from 'react-router-dom'
import { HouseIcon } from '@cardinalapps/branding/icon'
import type { Glyph } from '@cardinalapps/branding/icon'
import { ClockCounterClockwiseIcon, MicrophoneStageIcon, MusicNoteIcon, VinylRecordIcon } from '@cardinalapps/ui/shell/Glyphs'
import { MusicRoutes } from '@cardinalapps/ui/src/lib/net/router'

export type SectionId = 'listen-now' | 'artists' | 'releases' | 'tracks' | 'history'

export type Section = {
  id: SectionId,
  root: string,
  // The pages opened from this section, which keep it lit.
  pages: string[],
  icon: Glyph,
}

// The legacy nav's sections, in its order. Playlists has a route but no nav item, as in legacy.
export const SECTIONS: Section[] = [
  { id: 'listen-now', root: MusicRoutes.root, pages: [], icon: HouseIcon },
  { id: 'artists', root: MusicRoutes.artists, pages: [MusicRoutes.artist], icon: MicrophoneStageIcon },
  { id: 'releases', root: MusicRoutes.releases, pages: [MusicRoutes.release], icon: VinylRecordIcon },
  { id: 'tracks', root: MusicRoutes.tracks, pages: [], icon: MusicNoteIcon },
  { id: 'history', root: MusicRoutes.history, pages: [], icon: ClockCounterClockwiseIcon },
]

export const sectionAt = (pathname: string): { section: Section, atRoot: boolean } | undefined => {
  for (const section of SECTIONS) {
    if (matchPath(section.root, pathname)) {
      return { section, atRoot: true }
    }
    if (section.pages.some((page) => matchPath(page, pathname))) {
      return { section, atRoot: false }
    }
  }

  return undefined
}
