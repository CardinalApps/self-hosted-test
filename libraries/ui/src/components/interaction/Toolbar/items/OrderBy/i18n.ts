import { StringList } from "../../../../../types/i18n"

const i18n: StringList = {
  "orderby": {
    "en": "Order by",
  },
  "orderby.createdAt": {
    "en": "Date Indexed",
  },
  "orderby.modifiedAt": {
    "en": "Date Modified",
  },
  "orderby.takenAt": {
    "en": "Date Taken",
  },
  // Photo albums are created by the user, so their createdAt is a real
  // creation date rather than the "date indexed" it means to a media library.
  "orderby.photo-albums.createdAt": {
    "en": "Date Created",
  },
  "orderby.title": {
    "en": "Title",
  },
  "orderby.year": {
    "en": "Year",
  },
  "orderby.name": {
    "en": "Name",
  },
  "orderby.duration": {
    "en": "Duration",
  },
  "orderby.bitrate": {
    "en": "Bitrate",
  },
  "orderby.trackNumber": {
    "en": "Track Number",
  },
  "orderby.discNumber": {
    "en": "Disc Number",
  },
  "orderby.playCount": {
    "en": "Play Count",
  },
  "orderby.random": {
    "en": "Random",
  },
}

export default i18n
