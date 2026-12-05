import type { MenuItemGroup } from '@cardinalapps/ui/src/components/interaction/ContextMenu/useRightClickMenu'

import i18n from '../components/AppRoot/i18n.json'

// The app's own group in the custom right-click menu, for both builds.
export const topLevelContextMenuItems: MenuItemGroup[] = [
  {
    groupName: i18n['app.context-menu-group-name']['en'],
    items: [
      {
        render: () => <span>{i18n['app.context-menu.settings']['en']}</span>,
        onClick: () => console.log('Settings clicked'),
      },
    ],
  },
]
