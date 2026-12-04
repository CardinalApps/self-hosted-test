import type { StringList } from '../../../types/i18n'

const i18n: StringList = {
  "state-view.loading": {
    "en": "Loading",
  },
  "state-view.retry": {
    "en": "Retry",
  },
  "state-view.failed": {
    "en": "Couldn't load {what}",
  },
  "state-view.unreachable": {
    "en": "Couldn't reach the Media Server at {host}",
  },
  "state-view.unreachable-unnamed": {
    "en": "Couldn't reach the Media Server",
  },
  "state-view.answered": {
    "en": "The Media Server answered {status}",
  },
  "state-view.not-found": {
    "en": "The Media Server has nothing with this ID.",
  },
  "state-view.forbidden.title": {
    "en": "Not available to your account",
  },
  "state-view.forbidden.message": {
    "en": "Your account on {server} can't use {what}. The server's owner can change that.",
  },
  "state-view.forbidden.message-unnamed": {
    "en": "Your account on this server can't use {what}. The server's owner can change that.",
  },
}

export default i18n
