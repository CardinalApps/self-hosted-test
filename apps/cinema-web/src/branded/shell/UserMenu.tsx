import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useSelector } from 'react-redux'
import { Avatar } from '@cardinalapps/branding/avatar'
import { Icon, CloudIcon, HardDrivesIcon, SignOutIcon, UserSwitchIcon } from '@cardinalapps/branding/icon'
import { Menu, MenuContent, MenuGroup, MenuItem, MenuSeparator, MenuTrigger } from '@cardinalapps/branding/menu'
import { useToast } from '@cardinalapps/branding/toast'
import { signedInUser } from '@cardinalapps/ui/shell/BrandedLogin'
import { focusRing } from '@cardinalapps/ui/shell/Layout'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import useMediaServerConnection from '@cardinalapps/ui/src/hooks/useMediaServerConnection'
import { useCardinalSignIn } from '@cardinalapps/ui/src/components/features/AppBase/useLoginForm'
import useSSOLogin from '@cardinalapps/ui/src/components/interaction/SSOLogin/useSSOLogin'
import { useGetInstanceQuery } from '@cardinalapps/ui/src/store/apis/instance'
import { cloudUserSelectors } from '@cardinalapps/ui/src/store/slices/cloudUser'
import { mediaServerSelectors } from '@cardinalapps/ui/src/store/slices/mediaServer'
import { mediaServerUserSelectors } from '@cardinalapps/ui/src/store/slices/mediaServerUser'
import userMenuStrings from '@cardinalapps/ui/src/components/interaction/UserMenu/i18n'
import loginStrings from '@cardinalapps/ui/src/components/features/LoginScreen/i18n'

import { version } from '../../../package.json'
import strings from '../i18n'
import { routeOf } from './UserMenuRoute'

export type UserMenuProps = {
  // The server's name as the Cardinal-hosted build knows it; the self-hosted build asks the server.
  serverName?: string,
  onWhosWatching: () => void,
  // Only where there is another server to go to: the Cardinal-hosted build.
  onSwitchServer?: () => void,
  // Only where the app can sign in to Cardinal from here.
  onCardinalSignIn?: () => void,
  onLogOut: () => unknown,
}

const Section = ({ label, children, ...data }: { label: string, children: ReactNode, 'data-testid': string, 'data-route'?: string, 'data-secure'?: string }) => (
  <MenuGroup label={label} {...data} className="flex flex-col gap-[calc(var(--cb-space-2xs)/2)] py-2xs [&>[role=presentation]:first-child]:type-label [&>[role=presentation]:first-child]:text-label">
    {children}
  </MenuGroup>
)

const Line = ({ children, tone = 'soft', testId }: { children: ReactNode, tone?: 'soft' | 'body' | 'good' | 'warning', testId?: string }) => {
  const color = { soft: 'text-text-soft', body: 'text-text-body', good: 'text-status-good', warning: 'text-label' }[tone]

  return <p data-testid={testId} className={`m-0 px-s type-body-s ${color} break-words`}>{children}</p>
}

const Name = ({ children, testId }: { children: ReactNode, testId?: string }) => (
  <p data-testid={testId} className="m-0 truncate px-s font-text type-body font-semibold text-text">{children}</p>
)

/*
  Log in with Cardinal on the self-hosted build: the login page's popup, which signs this server in
  as the Cardinal account's linked user. Call it where it stays mounted while the popup is open.
*/
export const useSelfHostedCardinalSignIn = (cardinalAppId: string) => {
  const cardinal = useCardinalSignIn()
  const sso = useSSOLogin({
    appId: cardinalAppId,
    instanceId: cardinal.popup.instanceId,
    serverName: cardinal.popup.serverName,
    invitationCode: cardinal.popup.invitationCode,
    onSSOSuccess: cardinal.onSSOSuccess,
  })

  return sso.open
}

// "Signed in as <name>" when a Cardinal sign-in started from the menu lands, as the TV says it.
const useCardinalWelcome = (signedIn: boolean, name: string | undefined) => {
  const t = useStrings(strings)
  const toast = useToast()
  const was = useRef(signedIn)

  useEffect(() => {
    if (signedIn && !was.current && name) {
      toast.add({
        id: 'cardinal-signed-in',
        tone: 'good',
        title: t('branded.user-menu.cardinal-signed-in.title', { name }),
        body: t('branded.user-menu.cardinal-signed-in.body'),
      })
    }
    was.current = signedIn
  }, [signedIn, name, t, toast])
}

/*
  The avatar and its menu: who is watching, on which server, over what connection, and the ways to
  change each, in the TV's four sections.
*/
const UserMenu = ({ serverName, onWhosWatching, onSwitchServer, onCardinalSignIn, onLogOut }: UserMenuProps) => {
  const t = useStrings(strings)
  const menu = useStrings(userMenuStrings)
  const login = useStrings(loginStrings)
  const localUser = useSelector(mediaServerUserSelectors.current)
  const user = signedInUser(localUser)
  const cloudSignedIn = Boolean(useSelector(cloudUserSelectors.loggedIn))
  const cloudUser = useSelector(cloudUserSelectors.current)
  const health = useSelector(mediaServerSelectors.health)
  const { data: instance } = useGetInstanceQuery()
  const { origin, kind } = useMediaServerConnection()
  const [loggingOut, setLoggingOut] = useState(false)

  const guest = user?.kind === 'guest'
  const onServer = guest ? t('branded.user-menu.guest') : user?.name ?? ''
  const name = guest ? login('guest-account.name') : user?.name ?? ''
  const cloudName = cloudUser.publicName
  const email = typeof cloudUser.pii?.email === 'string' ? cloudUser.pii.email : ''

  let accountName: string
  let accountDetail: string
  if (cloudSignedIn && cloudName) {
    accountName = cloudName
    accountDetail = !user ? t('branded.user-menu.connecting')
      : user.kind === 'cardinal' ? t('branded.user-menu.cloud-here', { email })
        : t('branded.user-menu.cloud-as', { email, name: onServer })
  } else if (!user) {
    accountName = t('branded.user-menu.connecting')
    accountDetail = ''
  } else {
    accountName = onServer
    accountDetail = user.kind === 'cardinal' ? t('branded.user-menu.local-cardinal')
      : guest ? t('branded.user-menu.local-guest') : t('branded.user-menu.local-account')
  }

  let serverDetail = t('branded.user-menu.connecting')
  if (health === 'error') {
    serverDetail = t('branded.user-menu.not-responding')
  } else if (instance?.instanceId) {
    serverDetail = t('branded.user-menu.instance', { id: instance.instanceId })
  }

  const url = origin ?? window.location.origin
  const secure = new URL(url, window.location.href).protocol === 'https:'
  const route = t(`branded.user-menu.route.${routeOf(url, kind)}`)

  useCardinalWelcome(cloudSignedIn, cloudName)

  const logOut = async () => {
    setLoggingOut(true)
    try {
      await onLogOut()
    } finally {
      setLoggingOut(false)
    }
  }

  return (
    <Menu>
      <MenuTrigger
        data-testid="user-menu-avatar"
        aria-label={t('branded.user-menu.label', { name })}
        className={`cursor-pointer rounded-circle border-0 bg-transparent p-0 transition-[scale,box-shadow] duration-fast ease-standard hover:[box-shadow:var(--cb-interaction-hover-shadow)] focus-visible:scale-110 focus-visible:shadow-glow-focus data-popup-open:shadow-glow-focus motion-reduce:transition-none motion-reduce:focus-visible:scale-100 ${focusRing}`}
      >
        <Avatar name={name} kind={user?.kind} size="md" label={null} className="text-(length:--cb-type-title-font-size)" />
      </MenuTrigger>
      <MenuContent align="end" data-testid="user-menu" className="w-[min(calc(100vw-2*var(--cb-space-s)),22.5rem)] origin-(--transform-origin) transition-[opacity,scale] data-starting-style:scale-96 data-ending-style:scale-96 [&_[data-slot=menu-item]]:py-2xs [&_[data-slot=menu-item]]:type-body-s">
        <Section label={t('branded.user-menu.account')} data-testid="user-menu-account">
          <Name testId="user-menu-account-name">{accountName}</Name>
          {accountDetail && <Line>{accountDetail}</Line>}
          {loggingOut && <Line testId="user-menu-busy">{t('branded.user-menu.logging-out')}</Line>}
        </Section>
        <MenuItem data-testid="user-menu-whos-watching" onClick={onWhosWatching}>
          <Icon icon={UserSwitchIcon} />
          {menu('user-menu.whos-watching')}
        </MenuItem>
        {onCardinalSignIn && !cloudSignedIn && (
          <MenuItem data-testid="user-menu-log-in-cardinal" onClick={onCardinalSignIn}>
            <Icon icon={CloudIcon} />
            {t('branded.user-menu.log-in-cardinal')}
          </MenuItem>
        )}
        <MenuItem data-testid="user-menu-log-out" onClick={() => { void logOut() }} disabled={loggingOut}>
          <Icon icon={SignOutIcon} />
          {login('footer.log-out')}
        </MenuItem>
        <MenuSeparator />
        <Section label={t('branded.user-menu.server')} data-testid="user-menu-server">
          <Name testId="user-menu-server-name">{serverName || instance?.serverName || t('branded.user-menu.server-unnamed')}</Name>
          <Line testId="user-menu-server-detail">{serverDetail}</Line>
          {instance?.kioskMode && <Line testId="user-menu-kiosk">{t('branded.user-menu.kiosk')}</Line>}
        </Section>
        {onSwitchServer && (
          <MenuItem data-testid="user-menu-switch-server" onClick={onSwitchServer}>
            <Icon icon={HardDrivesIcon} />
            {t('branded.user-menu.switch-server')}
          </MenuItem>
        )}
        <MenuSeparator />
        <Section label={t('branded.user-menu.connection')} data-testid="user-menu-connection" data-route={kind === 'relay' ? 'relay' : 'local'} data-secure={String(secure)}>
          <Line tone="body" testId="user-menu-route"><span className="me-s">{t('branded.user-menu.route')}</span>{route}</Line>
          <Line tone={secure ? 'good' : 'warning'} testId="user-menu-security">
            <span className="me-s">{t('branded.user-menu.security')}</span>{secure ? t('branded.user-menu.secure') : t('branded.user-menu.not-secure')}
          </Line>
          <Line>{url}</Line>
        </Section>
        <MenuSeparator />
        <Section label={t('branded.user-menu.about')} data-testid="user-menu-about">
          <Line testId="user-menu-version">{t('branded.user-menu.version', { version })}</Line>
        </Section>
      </MenuContent>
    </Menu>
  )
}

export default UserMenu
