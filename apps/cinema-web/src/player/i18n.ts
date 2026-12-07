import type { StringList } from '@cardinalapps/ui/src/types/i18n'

const i18n = {
  "intent.part": {
    "en": "{title} (part {n})",
  },
  "intent.untitled": {
    "en": "Video",
  },
  "intent.extra.behind_the_scenes": {
    "en": "Behind the scenes",
  },
  "intent.extra.deleted_scene": {
    "en": "Deleted scene",
  },
  "intent.extra.featurette": {
    "en": "Featurette",
  },
  "intent.extra.interview": {
    "en": "Interview",
  },
  "intent.extra.scene": {
    "en": "Scene",
  },
  "intent.extra.short": {
    "en": "Short",
  },
  "intent.extra.trailer": {
    "en": "Trailer",
  },
  "load.failed": {
    "en": "Couldn't load this video",
  },
  "load.nothing": {
    "en": "Nothing to play.",
  },
  "load.unreachable": {
    "en": "Couldn't reach the Media Server.",
  },
  "load.answered": {
    "en": "The Media Server answered {status}.",
  },
  "error.unplayable.title": {
    "en": "Can't play {title} right now",
  },
  "error.unplayable.reason": {
    "en": "This browser can't decode this file, and the Media Server couldn't convert it.",
  },
  "error.http.title": {
    "en": "The Media Server couldn't send this video",
  },
  "error.http.body": {
    "en": "It answered {status} for {title}.",
  },
  "error.repeat.title": {
    "en": "The Media Server keeps stopping {title}",
  },
  "error.repeat.body": {
    "en": "This video keeps stopping. Try again in a moment.",
  },
  "error.network.title": {
    "en": "Lost the connection to the Media Server",
  },
  "error.network.body": {
    "en": "Couldn't reach {host}. Check the network, then try again.",
  },
  "error.decode.title": {
    "en": "This video stopped playing",
  },
  "error.decode.body": {
    "en": "This browser couldn't play it: {message}",
  },
  "error.auth.title": {
    "en": "The Media Server stopped this video",
  },
  "error.auth.body": {
    "en": "It no longer accepts this session. Sign in again from the user menu.",
  },
  "error.this-video": {
    "en": "this video",
  },
  "options.title": {
    "en": "Options",
  },
  "options.audio": {
    "en": "Audio",
  },
  "options.subtitles": {
    "en": "Subtitles",
  },
  "options.speed": {
    "en": "Speed",
  },
  "options.speed.normal": {
    "en": "Normal",
  },
  "options.chapters": {
    "en": "Chapters",
  },
  "options.chapters.count": {
    "en": "{n} chapters",
  },
  "options.version": {
    "en": "Version",
  },
  "options.version.original": {
    "en": "Original",
  },
  "options.conversion.remux": {
    "en": "Repackaged for this browser",
  },
  "options.conversion.audio": {
    "en": "Converting audio for this browser",
  },
  "options.conversion.full": {
    "en": "Converting video for this browser",
  },
  "options.diagnostics": {
    "en": "Diagnostics",
  },
  "options.off": {
    "en": "Off",
  },
  "options.audio.default-only": {
    "en": "The browser plays the file's default track",
  },
  "options.subtitles.image": {
    "en": "Image subtitles ({format}) aren't supported yet",
  },
  "options.subtitles.embedded": {
    "en": "This subtitle can't be shown yet",
  },
  "options.subtitles.file": {
    "en": "This subtitle file can't be shown yet",
  },
  "language.unknown": {
    "en": "Unknown language",
  },
  "track.forced": {
    "en": "(forced)",
  },
  "track.sdh": {
    "en": "(SDH)",
  },
  "audio.mono": {
    "en": "mono",
  },
  "audio.stereo": {
    "en": "stereo",
  },
  "chapter.numbered": {
    "en": "Chapter {n}",
  },
} satisfies StringList

export default i18n
