import type { StringList } from '@cardinalapps/ui/src/types/i18n'

// The settings panel's strings: its tabs, the General and Music Playback settings, and the theme and shortcut editors.
const i18n: StringList = {
  "settings.title": {
    "en": "Settings",
  },
  "settings.section.global": {
    "en": "Global",
  },
  "settings.section.music": {
    "en": "Music",
  },
  "settings.tab.general": {
    "en": "General",
  },
  "settings.tab.theme": {
    "en": "Theme",
  },
  "settings.tab.shortcuts": {
    "en": "Keyboard Shortcuts",
  },
  "settings.tab.music-playback": {
    "en": "Music Playback",
  },

  "settings.general.appearance": {
    "en": "Appearance",
  },
  "settings.general.behavior": {
    "en": "Behavior",
  },
  "settings.general.glass": {
    "en": "Glass",
  },
  "settings.general.glass.help": {
    "en": "The header and player let the page show through.",
  },
  "settings.general.floating-sidebar": {
    "en": "Float the playback sidebar",
  },
  "settings.general.floating-sidebar.help": {
    "en": "It sits over the page instead of beside it.",
  },
  "settings.general.new-tab": {
    "en": "Open other Cardinal apps in a new tab",
  },
  "settings.general.context-menu": {
    "en": "Cardinal's right-click menu",
  },
  "settings.general.context-menu.help": {
    "en": "Instead of the browser's own.",
  },
  "settings.general.developer-mode": {
    "en": "Developer mode",
  },

  "settings.playback.player": {
    "en": "Music Player",
  },
  "settings.playback.timeout": {
    "en": "Playback timeout",
  },
  "settings.playback.timeout.help": {
    "en": "How long a track may take to start before it's skipped.",
  },
  "settings.playback.timeout.unit": {
    "en": "ms",
  },
  "settings.playback.multi-player": {
    "en": "Multi-Player",
  },
  "settings.playback.max-players": {
    "en": "Players",
  },
  "settings.playback.max-players.help": {
    "en": "How many players can be open at once.",
  },
  "settings.playback.max-playing": {
    "en": "Playing at once",
  },

  "settings.theme.theme": {
    "en": "Theme",
  },
  "settings.theme.light": {
    "en": "Light",
  },
  "settings.theme.dark": {
    "en": "Dark",
  },
  "settings.theme.more": {
    "en": "More for this theme",
  },
  "settings.theme.accent": {
    "en": "Accent",
  },
  "settings.theme.accent.other": {
    "en": "Another color",
  },
  "settings.theme.customize": {
    "en": "Colors and type",
  },
  "settings.theme.customize.help": {
    "en": "Changing the Light or Dark theme saves a copy of it as your own.",
  },
  "settings.theme.reset-token": {
    "en": "Reset {name}",
  },
  "settings.theme.group.backgrounds": {
    "en": "Backgrounds",
  },
  "settings.theme.group.text": {
    "en": "Text",
  },
  "settings.theme.group.lines": {
    "en": "Lines and fields",
  },
  "settings.theme.group.status": {
    "en": "Status",
  },
  "settings.theme.group.glass": {
    "en": "Glass",
  },
  "settings.theme.group.type": {
    "en": "Type",
  },
  "settings.theme.token.--bg-2": {
    "en": "Page",
  },
  "settings.theme.token.--bg-1": {
    "en": "Bars and menus",
  },
  "settings.theme.token.--bg-3": {
    "en": "Hover",
  },
  "settings.theme.token.--bg-5": {
    "en": "Behind the app",
  },
  "settings.theme.token.--text-color-1": {
    "en": "Titles",
  },
  "settings.theme.token.--text-color-2": {
    "en": "Text",
  },
  "settings.theme.token.--text-color-3": {
    "en": "Secondary text",
  },
  "settings.theme.token.--text-color-4": {
    "en": "Unavailable",
  },
  "settings.theme.token.--border-color-1": {
    "en": "Rules",
  },
  "settings.theme.token.--border-color-focus": {
    "en": "Focus ring",
  },
  "settings.theme.token.--input-bg": {
    "en": "Fields",
  },
  "settings.theme.token.--scrollbar-color": {
    "en": "Scrollbar",
  },
  "settings.theme.token.--info": {
    "en": "Information",
  },
  "settings.theme.token.--success": {
    "en": "Success",
  },
  "settings.theme.token.--warning": {
    "en": "Warning",
  },
  "settings.theme.token.--danger": {
    "en": "Danger",
  },
  "settings.theme.token.--glass-bg": {
    "en": "Tint",
  },
  "settings.theme.token.--glass-blur": {
    "en": "Blur",
  },
  "settings.theme.token.--font-family": {
    "en": "Font",
  },
  "settings.theme.font.default": {
    "en": "Default",
  },
  "settings.theme.rename": {
    "en": "Rename…",
  },
  "settings.theme.duplicate": {
    "en": "Duplicate",
  },
  "settings.theme.copy": {
    "en": "Copy",
  },
  "settings.theme.paste": {
    "en": "Paste a theme",
  },
  "settings.theme.reset": {
    "en": "Reset",
  },
  "settings.theme.delete": {
    "en": "Delete…",
  },
  "settings.theme.rename.title": {
    "en": "Rename theme",
  },
  "settings.theme.name": {
    "en": "Name",
  },
  "settings.theme.delete.title": {
    "en": "Delete {name}?",
  },
  "settings.theme.delete.message": {
    "en": "This can't be undone.",
  },

  "settings.shortcuts.single-key": {
    "en": "Single-key shortcuts",
  },
  "settings.shortcuts.single-key.help": {
    "en": "Shortcuts that use only Cmd or Ctrl work from the key alone.",
  },
  "settings.shortcuts.set": {
    "en": "Shortcuts",
  },
  "settings.shortcuts.more": {
    "en": "More for this set",
  },
  "settings.shortcuts.keys": {
    "en": "Keys for {action}",
  },
  "settings.shortcuts.action": {
    "en": "Action",
  },
  "settings.shortcuts.press-keys": {
    "en": "Press keys…",
  },
  "settings.shortcuts.add": {
    "en": "Add a shortcut",
  },
  "settings.shortcuts.remove": {
    "en": "Remove {action}",
  },
  "settings.shortcuts.conflict": {
    "en": "Another shortcut uses these keys.",
  },
  "settings.shortcuts.rename": {
    "en": "Rename…",
  },
  "settings.shortcuts.duplicate": {
    "en": "Duplicate",
  },
  "settings.shortcuts.reset": {
    "en": "Reset to defaults",
  },
  "settings.shortcuts.delete": {
    "en": "Delete…",
  },
  "settings.shortcuts.rename.title": {
    "en": "Rename shortcut set",
  },
  "settings.shortcuts.delete.title": {
    "en": "Delete {name}?",
  },
  "settings.shortcuts.delete.message": {
    "en": "The Default set will be used instead.",
  },

  "settings.cancel": {
    "en": "Cancel",
  },
  "settings.save": {
    "en": "Save",
  },
  "settings.delete": {
    "en": "Delete",
  },
}

export default i18n
