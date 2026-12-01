import { useSelector } from 'react-redux'
import cinemaIcon from '@cardinalapps/branding/logos/cinema/icon.svg'
import { Avatar } from '@cardinalapps/branding/avatar'
import { Card } from '@cardinalapps/branding/card'
import { Icon, HardDrivesIcon, SignOutIcon, UserSwitchIcon } from '@cardinalapps/branding/icon'
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from '@cardinalapps/branding/menu'
import { Text } from '@cardinalapps/branding/text'
import { GateFrame } from '@cardinalapps/ui/shell/GateFrame'
import { signedInUser } from '@cardinalapps/ui/shell/BrandedLogin'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import { mediaServerUserSelectors } from '@cardinalapps/ui/src/store/slices/mediaServerUser'
import userMenuStrings from '@cardinalapps/ui/src/components/interaction/UserMenu/i18n'
import loginStrings from '@cardinalapps/ui/src/components/features/LoginScreen/i18n'

import strings from './i18n'

type SignedInProps = {
  serverName?: string,
  onWhosWatching: () => void,
  // Only where there is another server to go to: the Cardinal-hosted build.
  onSwitchServer?: () => void,
  onLogOut: () => void,
}

const focusRing = 'outline-none focus-visible:outline-solid focus-visible:outline-(length:--cb-interaction-focus-width) focus-visible:outline-offset-(length:--cb-interaction-focus-offset) focus-visible:outline-(color:--cb-interaction-focus-outline)'

/*
  Stands in for the app once someone is signed in, until the rest of Cinema is branded: who is
  watching, on which server, and the user menu's ways back into the login.
*/
const SignedIn = ({ serverName, onWhosWatching, onSwitchServer, onLogOut }: SignedInProps) => {
  const t = useStrings(strings)
  const menu = useStrings(userMenuStrings)
  const login = useStrings(loginStrings)
  const user = signedInUser(useSelector(mediaServerUserSelectors.current))
  const name = user?.kind === 'guest' ? login('guest-account.name') : user?.name ?? ''

  const userMenu = (
    <Menu>
      <MenuTrigger
        data-testid="user-menu-avatar"
        aria-label={t('branded.user-menu.label', { name })}
        className={`cursor-pointer rounded-circle border-0 bg-transparent p-0 ${focusRing}`}
      >
        <Avatar name={name} kind={user?.kind} size="md" label={null} />
      </MenuTrigger>
      <MenuContent align="end">
        <MenuItem data-testid="user-menu-whos-watching" onClick={onWhosWatching}>
          <Icon icon={UserSwitchIcon} />
          {menu('user-menu.whos-watching')}
        </MenuItem>
        {onSwitchServer && (
          <MenuItem data-testid="user-menu-switch-server" onClick={onSwitchServer}>
            <Icon icon={HardDrivesIcon} />
            {menu('user-menu.switch-server')}
          </MenuItem>
        )}
        <MenuSeparator />
        <MenuItem data-testid="user-menu-log-out" onClick={onLogOut}>
          <Icon icon={SignOutIcon} />
          {menu('user-menu.logout')}
        </MenuItem>
      </MenuContent>
    </Menu>
  )

  return (
    <GateFrame app={{ name: t('branded.app-name'), icon: cinemaIcon }} aside={userMenu}>
      <Card className="gap-s" data-testid="branded-signed-in">
        <div className="flex items-center gap-s">
          <Avatar name={name} kind={user?.kind} size="lg" label={null} />
          <div className="flex min-w-0 flex-col gap-2xs">
            <Text step="heading" level={1} className="m-0 truncate text-text">{t('branded.signed-in.title', { name })}</Text>
            <p className="m-0 truncate type-body text-text-soft" data-testid="branded-signed-in-server">
              {serverName ? t('branded.signed-in.server', { server: serverName }) : t('branded.signed-in.server-unnamed')}
            </p>
          </div>
        </div>
        <p className="m-0 type-body-s text-text-soft">{t('branded.signed-in.placeholder')}</p>
      </Card>
    </GateFrame>
  )
}

export default SignedIn
