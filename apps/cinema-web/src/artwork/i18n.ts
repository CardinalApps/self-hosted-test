import type { StringList } from '@cardinalapps/ui/src/types/i18n'

// The artwork credit on the title pages, and the artwork picker.
const i18n: StringList = {
  // Followed by the providers' names, each a link: "Artwork from fanart.tv, TMDB".
  "artwork.credit": {
    "en": "Artwork from",
  },
  "artwork.change": {
    "en": "Change artwork",
  },
  "artwork.change-season": {
    "en": "Change {season} poster",
  },
  "artwork.title": {
    "en": "Change artwork",
  },
  "artwork.kinds": {
    "en": "Kind of artwork",
  },
  "artwork.kind.poster": {
    "en": "Poster",
  },
  "artwork.kind.backdrop": {
    "en": "Backdrop",
  },
  "artwork.kind.logo": {
    "en": "Logo",
  },
  "artwork.kind.clearart": {
    "en": "Clearart",
  },
  "artwork.current.picked": {
    "en": "Showing artwork someone picked.",
  },
  "artwork.current.provider": {
    "en": "Showing online artwork, chosen automatically.",
  },
  "artwork.current.local": {
    "en": "Showing the artwork from your files.",
  },
  "artwork.current.none": {
    "en": "No artwork of this kind yet.",
  },
  "artwork.automatic": {
    "en": "Use automatic",
  },
  "artwork.options": {
    "en": "Online artwork",
  },
  "artwork.option.current": {
    "en": "In use",
  },
  // "EN · 1000×1500", read out for an option's button.
  "artwork.option.label": {
    "en": "{language}, {size}",
  },
  "artwork.textless": {
    "en": "No text",
  },
  "artwork.loading": {
    "en": "Loading the options",
  },
  "artwork.failed": {
    "en": "The artwork could not be changed",
  },
  "artwork.empty.disabled": {
    "en": "Online artwork is turned off. An administrator can turn it on in the Admin app, under Cloud Services.",
  },
  "artwork.empty.no_id": {
    "en": "This title has no TMDB, IMDb or TVDB id, so online artwork can't be looked up. Add one to the folder name, like {example}.",
  },
  "artwork.empty.unavailable": {
    "en": "Cardinal Cloud can't be reached right now. Try again in a moment.",
  },
  "artwork.empty.paused": {
    "en": "Cardinal has paused online artwork from this provider for now. Artwork already on your server stays.",
  },
  "artwork.empty.error": {
    "en": "The options could not be loaded.",
  },
  "artwork.empty.none": {
    "en": "No online artwork of this kind exists for this title.",
  },
  "artwork.retry": {
    "en": "Try again",
  },
  "artwork.contribute": {
    "en": "Add artwork on {name}",
  },
}

export default i18n
