import type { StringList } from '@cardinalapps/ui/src/types/i18n'

import legacy from '../../../pages/Artist/i18n.json'

// The legacy page's words, which the shared formatting in `pages/Artist/artistMeta.ts` reads, and the branded page's own.
const i18n: StringList = {
  ...legacy,
  "artist.back": {
    "en": "Artists",
  },
  "artist.what": {
    "en": "this artist",
  },
  "artist.untitled": {
    "en": "Unknown artist",
  },
  "artist.play": {
    "en": "Play",
  },
  "artist.shuffle": {
    "en": "Shuffle",
  },
  "artist.more": {
    "en": "More ways to play",
  },
  "artist.more.title": {
    "en": "Play {name}",
  },
  "artist.mix.playing": {
    "en": "Playing",
  },
  "artist.section.discography": {
    "en": "Discography",
  },
  "artist.section.disk": {
    "en": "On disk",
  },
  "artist.musicbrainz": {
    "en": "MusicBrainz",
  },
  "artist.musicbrainz.label": {
    "en": "{name} on MusicBrainz (opens in a new tab)",
  },
  "artist.timeline.favorites": {
    "en": "Favorites from {title}",
  },
  "artist.timeline.beads": {
    "en": "Plays per track on {title}",
  },
}

export default i18n
