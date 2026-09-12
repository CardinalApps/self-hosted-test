import { useState } from 'react'
import type { PropsWithChildren } from 'react'
import { useSelector } from 'react-redux'
import clsx from 'clsx'

import { settingsSelectors } from '../../../store/slices/settings'

import { CardinalApp } from '../../../lib/env/cardinal'
import { getOtherAppUrl } from '../../../lib/net/otherAppUrl'

import useMediaServerConnection from '../../../hooks/useMediaServerConnection'

import Popout from '../../layout/Popout'
import type { PopoutAnchor } from '../../layout/Popout'
import BrandLogo from '../../layout/BrandLogo'
import type { BrandLogoIcon } from '../../layout/BrandLogo/BrandLogo'
import Icon from '../../typography/Icon'

import i18n from './i18n'

import './AppMenu.css'

type AppMenuProps = {
  align: 'left' | 'center' | 'right',
  target?: '_blank',
}

const APPS: { app: CardinalApp, icon: BrandLogoIcon, name: string, titleAttr: string }[] = [
  { app: CardinalApp.ADMIN, icon: 'admin', name: 'app.name.admin', titleAttr: 'app.titleAttr.admin' },
  { app: CardinalApp.MUSIC, icon: 'cardinal_music', name: 'app.name.music', titleAttr: 'app.titleAttr.music' },
  { app: CardinalApp.PHOTOS, icon: 'cardinal_photos', name: 'app.name.photos', titleAttr: 'app.titleAttr.photos' },
  { app: CardinalApp.CINEMA, icon: 'cardinal_cinema', name: 'app.name.cinema', titleAttr: 'app.titleAttr.cinema' },
]

const ALIGN_TO_ANCHOR: Record<AppMenuProps['align'], { position: PopoutAnchor, origin: PopoutAnchor }> = {
  left: { position: 'tl', origin: 'bl' },
  center: { position: 'tc', origin: 'bm' },
  right: { position: 'tr', origin: 'br' },
}

/**
 * AppMenu.
 */
const AppMenu = ({
  align = 'center',
  target,
}: PropsWithChildren<AppMenuProps>) => {
  const { lang } = useSelector(settingsSelectors.current)
  const [isOpen, setIsOpen] = useState(false)
  const { position, origin } = ALIGN_TO_ANCHOR[align]
  const connection = useMediaServerConnection()

  const apps = APPS
    .map((entry) => ({ ...entry, url: getOtherAppUrl(entry.app, '', connection) }))
    .filter((entry): entry is typeof entry & { url: string } => !!entry.url)

  // Every app here lives on the Media Server, so a session with no way to reach it has no menu
  if (!apps.length) {
    return null
  }

  return (
    <Popout
      open={isOpen}
      onClose={() => setIsOpen(false)}
      position={position}
      origin={origin}
      offset={10}
      width={230}
      title={i18n['icon.title'][lang]}
      trigger={
        <button
          className={clsx('popout-icon-trigger', 'app-menu-trigger', { open: isOpen })}
          type="button"
          title={i18n['icon.title'][lang]}
          onClick={() => setIsOpen((o) => !o)}
        >
          <Icon fa="fas fa-th" />
        </button>
      }
    >
      <div className="app-menu">
        <div className="web-apps">
          {apps.map(({ app, icon, name, titleAttr, url }) => (
            <div key={app}>
              <a href={url} target={target} title={i18n[titleAttr]['en']}>
                <BrandLogo icon={icon} size="m" />
                <div className="app-meta">
                  <h6 className="app-name">{i18n[name]['en']}</h6>
                </div>
              </a>
            </div>
          ))}
        </div>
      </div>
    </Popout>
  )
}

export default AppMenu
