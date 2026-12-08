import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useSelector } from 'react-redux'
import { Avatar } from '@cardinalapps/branding/avatar'
import { Icon, CaretDownIcon, CloudIcon, HardDrivesIcon, SignOutIcon, UserCircleIcon, UserSwitchIcon } from '@cardinalapps/branding/icon'
import { Menu, MenuContent, MenuGroup, MenuItem, MenuLinkItem, MenuSeparator, MenuTrigger } from '@cardinalapps/branding/menu'
import { useToast } from '@cardinalapps/branding/toast'
import { useCardinalSignIn } from '../../../components/features/AppBase/useLoginForm'
import headerStrings from '../../../components/features/AppHeader/i18n'
import useConnectionStatus from '../../../components/features/AppHeader/componenets/useConnectionStatus'
import loginStrings from '../../../components/features/LoginScreen/i18n'
import appMenuStrings from '../../../components/interaction/AppMenu/i18n'
import useSSOLogin from '../../../components/interaction/SSOLogin/useSSOLogin'
import userMenuStrings from '../../../components/interaction/UserMenu/i18n'
import useMediaServerConnection from '../../../hooks/useMediaServerConnection'
import { useStrings } from '../../../hooks/useStrings'
import { CardinalApp } from '../../../lib/env/cardinal'
import { getOtherAppUrl } from '../../../lib/net/otherAppUrl'
import { useGetInstanceQuery } from '../../../store/apis/instance'
import { appSelectors } from '../../../store/slices/app'
import { cloudUserSelectors } from '../../../store/slices/cloudUser'
import { mediaServerSelectors } from '../../../store/slices/mediaServer'
import { mediaServerUserSelectors } from '../../../store/slices/mediaServerUser'
import { settingsSelectors } from '../../../store/slices/settings'

import { signedInUser } from '../BrandedLogin'
import { focusRing } from '../Layout'
import strings from './i18n'
import { routeOf } from './route'

export type UserMenuProps = {
  // The app's name and version, under About.
  appName: string,
  version: string,
  // The server's name as the Cardinal-hosted build knows it; the self-hosted build asks the server.
  serverName?: string,
  onWhosWatching: () => void,
  // The switch-user item's words; Who's watching? when left out.
  switchUserLabel?: string,
  // Only where there is another server to go to: the Cardinal-hosted build.
  onSwitchServer?: () => void,
  // Only where the app can sign in to Cardinal from here.
  onCardinalSignIn?: () => void,
  // Left out where the app's menu has no Log out (Music, whose login screen has it).
  onLogOut?: () => unknown,
  /*
    `sections`, the TV's: account, server, connection, the other apps and about, each set out under
    its label.
    `quiet`, a desktop app's: the account and its actions, the app's own groups, then the server,
    the connection and the version behind one "About this server", Cardinal's pages and the other
    apps in a line each at the foot, and a smaller avatar to open it.
  */
  layout?: 'sections' | 'quiet',
  // The app's first actions (Settings), above switching user.
  actions?: ReactNode,
  // Quiet layout: more lines under About this server (what the server is busy with).
  about?: ReactNode,
  // The app's own groups, between the account's actions and the server.
  children?: ReactNode,
  // Open from the start (a story).
  defaultOpen?: boolean,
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
        title: t('user-menu.cardinal-signed-in.title', { name }),
        body: t('user-menu.cardinal-signed-in.body'),
      })
    }
    was.current = signedIn
  }, [signedIn, name, t, toast])
}

/*
  The header's legacy status dots, kept out of sight while all is well: a status that isn't, in
  words ("Cardinal Cloud: Not connected"). The Media Server account counts once it has been asked
  for; the Cardinal account only where it is expected (a local account linked to one, or the
  Cardinal-hosted build), since most self-hosted accounts never sign in to Cardinal.
*/
const useConnectionTrouble = () => {
  const header = useStrings(headerStrings)
  const t = useStrings(strings)
  const status = useConnectionStatus()
  const cloudHosted = useSelector(appSelectors.cloudHosted)
  const trouble: string[] = []

  if (status.mediaServer === 'not-connected') {
    trouble.push(t('user-menu.service-status', { service: header('cloud-status-icon.media-server.title'), status: header('cloud-status-icon.dots.not-connected') }))
  }
  if (status.cloud === 'not-connected' && !status.guest && (status.linked || cloudHosted)) {
    trouble.push(t('user-menu.service-status', { service: header('cloud-status-icon.cloud-services.title'), status: header('cloud-status-icon.dots.not-connected') }))
  }

  return trouble
}

const OTHER_APPS = [CardinalApp.ADMIN, CardinalApp.MUSIC, CardinalApp.PHOTOS, CardinalApp.CINEMA] as const

// Cardinal's other apps on this server, as the legacy header's app grid offered them.
const useOtherApps = () => {
  const apps = useStrings(appMenuStrings)
  const connection = useMediaServerConnection()

  return OTHER_APPS
    .map((app) => ({ app, name: apps.dynamic(`app.name.${app}`, app), url: getOtherAppUrl(app, '', connection) }))
    .filter((entry): entry is typeof entry & { url: string } => Boolean(entry.url))
}

const footLink = 'w-auto flex-none px-xs py-2xs type-body-s text-text-soft'

/*
  The avatar and its menu: who is signed in, on which server, over what connection, and the ways to
  change each. The TV lays these out as four sections; a desktop app keeps the account and its
  actions in front and the rest behind About this server.
*/
export const UserMenu = ({
  appName,
  version,
  serverName,
  onWhosWatching,
  switchUserLabel,
  onSwitchServer,
  onCardinalSignIn,
  onLogOut,
  layout = 'sections',
  actions,
  about,
  children,
  defaultOpen,
}: UserMenuProps) => {
  const t = useStrings(strings)
  const menu = useStrings(userMenuStrings)
  const login = useStrings(loginStrings)
  const localUser = useSelector(mediaServerUserSelectors.current)
  const user = signedInUser(localUser)
  const cloudSignedIn = Boolean(useSelector(cloudUserSelectors.loggedIn))
  const cloudUser = useSelector(cloudUserSelectors.current)
  const health = useSelector(mediaServerSelectors.health)
  const { open_apps_in_new_tab: newTab } = useSelector(settingsSelectors.current) as { open_apps_in_new_tab?: boolean }
  const { data: instance } = useGetInstanceQuery()
  const { origin, kind } = useMediaServerConnection()
  const otherApps = useOtherApps()
  const currentApp = useSelector(appSelectors.app)
  const [loggingOut, setLoggingOut] = useState(false)
  const [aboutOpen, setAboutOpen] = useState(false)
  const quiet = layout === 'quiet'
  const trouble = useConnectionTrouble()
  const attention = quiet && trouble.length > 0

  const guest = user?.kind === 'guest'
  const onServer = guest ? t('user-menu.guest') : user?.name ?? ''
  const name = guest ? login('guest-account.name') : user?.name ?? ''
  const cloudName = cloudUser.publicName
  const email = typeof cloudUser.pii?.email === 'string' ? cloudUser.pii.email : ''
  const tier = cloudUser.subscription ? t.dynamic(`user-menu.tier.${cloudUser.subscription}`, t('user-menu.tier.free')) : t('user-menu.tier.free')

  let accountName: string
  let accountDetail: string
  if (cloudSignedIn && cloudName) {
    accountName = cloudName
    accountDetail = !user ? t('user-menu.connecting')
      : quiet ? (user.kind === 'cardinal' ? t('user-menu.quiet.cloud-here', { tier }) : t('user-menu.quiet.cloud-as', { name: onServer, tier }))
        : user.kind === 'cardinal' ? t('user-menu.cloud-here', { email })
          : t('user-menu.cloud-as', { email, name: onServer })
  } else if (!user) {
    accountName = t('user-menu.connecting')
    accountDetail = ''
  } else {
    accountName = onServer
    accountDetail = quiet
      ? user.kind === 'cardinal' ? t('user-menu.quiet.cardinal') : guest ? t('user-menu.quiet.guest') : t('user-menu.quiet.local')
      : user.kind === 'cardinal' ? t('user-menu.local-cardinal')
        : guest ? t('user-menu.local-guest') : t('user-menu.local-account')
  }

  let serverDetail = t('user-menu.connecting')
  if (health === 'error') {
    serverDetail = t('user-menu.not-responding')
  } else if (instance?.instanceId) {
    serverDetail = t('user-menu.instance', { id: instance.instanceId })
  }

  const url = origin ?? window.location.origin
  const secure = new URL(url, window.location.href).protocol === 'https:'
  const route = t(`user-menu.route.${routeOf(url, kind)}`)
  const server = serverName || instance?.serverName || t('user-menu.server-unnamed')
  const linked = Boolean(localUser?.cardinalId)

  useCardinalWelcome(cloudSignedIn, cloudName)

  const logOut = async () => {
    if (!onLogOut) {
      return
    }
    setLoggingOut(true)
    try {
      await onLogOut()
    } finally {
      setLoggingOut(false)
    }
  }

  const switchUser = (
    <MenuItem data-testid="user-menu-whos-watching" onClick={onWhosWatching}>
      <Icon icon={UserSwitchIcon} />
      {switchUserLabel ?? menu('user-menu.whos-watching')}
    </MenuItem>
  )
  const cardinalSignIn = onCardinalSignIn && !cloudSignedIn && (
    <MenuItem data-testid="user-menu-log-in-cardinal" onClick={onCardinalSignIn}>
      <Icon icon={CloudIcon} />
      {quiet ? t('user-menu.sign-in-cardinal') : t('user-menu.log-in-cardinal')}
    </MenuItem>
  )
  const logOutItem = onLogOut && (
    <MenuItem data-testid="user-menu-log-out" onClick={() => { void logOut() }} disabled={loggingOut}>
      <Icon icon={SignOutIcon} />
      {login('footer.log-out')}
    </MenuItem>
  )
  const switchServer = onSwitchServer && (
    <MenuItem data-testid="user-menu-switch-server" onClick={onSwitchServer}>
      <Icon icon={HardDrivesIcon} />
      {t('user-menu.switch-server')}
    </MenuItem>
  )
  const target = newTab ? '_blank' : undefined
  const elsewhere = otherApps.filter(({ app }) => app !== currentApp)

  return (
    <Menu defaultOpen={defaultOpen} onOpenChange={(open) => { if (!open) setAboutOpen(false) }}>
      <MenuTrigger
        data-testid="user-menu-avatar"
        aria-label={attention ? t('user-menu.label-attention', { label: t('user-menu.label', { name }), issues: trouble.join('. ') }) : t('user-menu.label', { name })}
        data-attention={attention || undefined}
        className={quiet
          ? `relative flex size-[2.75rem] cursor-pointer items-center justify-center rounded-circle border-0 bg-transparent p-0 transition-colors duration-fast ease-standard hover:bg-surface-hover data-popup-open:bg-surface-hover motion-reduce:transition-none ${focusRing}`
          : `cursor-pointer rounded-circle border-0 bg-transparent p-0 transition-[scale,box-shadow] duration-fast ease-standard hover:[box-shadow:var(--cb-interaction-hover-shadow)] focus-visible:scale-110 focus-visible:shadow-glow-focus data-popup-open:shadow-glow-focus motion-reduce:transition-none motion-reduce:focus-visible:scale-100 ${focusRing}`}
      >
        <Avatar name={name} kind={user?.kind} size={quiet ? 'sm' : 'md'} label={null} className={quiet ? 'text-(length:--cb-type-body-font-size)' : 'text-(length:--cb-type-title-font-size)'} />
        {attention && (
          <span aria-hidden="true" data-testid="user-menu-attention" className="absolute end-[0.375rem] top-[0.375rem] size-[0.625rem] rounded-circle border-solid border-2 border-ground bg-status-warning" />
        )}
      </MenuTrigger>
      {quiet
        ? (
          <MenuContent
            align="end"
            data-testid="user-menu"
            data-layout="quiet"
            className="w-[min(calc(100vw-2*var(--cb-space-s)),20rem)] max-md:[&_[data-slot=menu-item]]:min-h-[2.75rem] max-md:[&_[data-slot=menu-radio-item]]:min-h-[2.75rem] [&_[data-slot=menu-item][data-highlighted]]:bg-surface-hover [&_[data-slot=menu-item][data-highlighted]]:text-text [&_[data-slot=menu-radio-item][data-highlighted]]:bg-surface-hover [&_[data-slot=menu-radio-item][data-highlighted]]:text-text transition-[opacity,translate] data-starting-style:-translate-y-2xs data-ending-style:-translate-y-2xs motion-reduce:transition-none [&_[data-slot=menu-item]]:py-2xs [&_[data-slot=menu-item]]:type-body-s [&_[data-slot=menu-radio-item]]:py-2xs [&_[data-slot=menu-radio-item]]:type-body-s"
          >
            {attention && (
              <div data-testid="user-menu-trouble" className="flex flex-col gap-[calc(var(--cb-space-2xs)/2)] pt-2xs pb-xs">
                {trouble.map((line) => <Line key={line} tone="warning">{line}</Line>)}
              </div>
            )}
            <div data-testid="user-menu-account" className="flex flex-col gap-[calc(var(--cb-space-2xs)/2)] pt-2xs pb-xs">
              <Name testId="user-menu-account-name">{accountName}</Name>
              {accountDetail && <Line testId="user-menu-account-detail">{accountDetail}</Line>}
              {loggingOut && <Line testId="user-menu-busy">{t('user-menu.logging-out')}</Line>}
            </div>
            {actions}
            {switchUser}
            {switchServer}
            {cardinalSignIn}
            {linked && (
              <MenuLinkItem data-testid="user-menu-my-account" href="https://account.cardinalapps.cloud" target="_blank">
                <Icon icon={UserCircleIcon} />
                {t('user-menu.my-account')}
              </MenuLinkItem>
            )}
            {logOutItem}
            {children}
            <MenuItem
              className="mt-xs"
              data-testid="user-menu-about-toggle"
              closeOnClick={false}
              aria-expanded={aboutOpen}
              onClick={() => setAboutOpen((open) => !open)}
            >
              <span className="min-w-0 flex-1">{t('user-menu.about-server')}</span>
              <Icon icon={CaretDownIcon} className={`text-text-soft transition-transform duration-fast ease-standard motion-reduce:transition-none ${aboutOpen ? 'rotate-180' : ''}`} />
            </MenuItem>
            {aboutOpen && (
              <div
                data-testid="user-menu-about"
                data-route={kind === 'relay' ? 'relay' : 'local'}
                data-secure={String(secure)}
                className="flex flex-col gap-[calc(var(--cb-space-2xs)/2)] pb-xs transition-opacity duration-fast ease-standard starting:opacity-0 motion-reduce:transition-none"
              >
                <Line tone="body" testId="user-menu-server-name">{server}</Line>
                <Line testId="user-menu-server-detail">{serverDetail}</Line>
                {instance?.kioskMode && <Line testId="user-menu-kiosk">{t('user-menu.kiosk')}</Line>}
                <Line testId="user-menu-route">
                  {t('user-menu.quiet.route', { route, security: secure ? t('user-menu.secure') : t('user-menu.not-secure') })}
                </Line>
                <Line testId="user-menu-url">{url}</Line>
                <Line testId="user-menu-cloud-status">{cloudSignedIn ? t('user-menu.quiet.cloud-on') : t('user-menu.quiet.cloud-off')}</Line>
                {about}
                <Line testId="user-menu-version">{t('user-menu.version', { app: appName, version })}</Line>
              </div>
            )}
            {otherApps.length > 0 && (
              <MenuGroup label={t('user-menu.apps')} data-testid="user-menu-apps" className="mt-xs flex flex-row flex-wrap items-center px-xs [&>:first-child]:sr-only">
                {otherApps.map(({ app, name: appLabel, url: href }) => (
                  <MenuLinkItem key={app} data-testid={`user-menu-app-${app}`} href={href} target={target} className={footLink}>
                    {appLabel}
                  </MenuLinkItem>
                ))}
              </MenuGroup>
            )}
            <MenuGroup label={t('user-menu.cardinal')} data-testid="user-menu-links" className="flex flex-row flex-wrap items-center px-xs [&>:first-child]:sr-only">
              <MenuLinkItem href="https://help.cardinalapps.io" target="_blank" className={footLink} data-testid="user-menu-docs">
                {t('user-menu.docs')}
              </MenuLinkItem>
              <MenuLinkItem href="https://cardinalapps.io/news" target="_blank" className={footLink} data-testid="user-menu-news">
                {t('user-menu.news')}
              </MenuLinkItem>
              <MenuLinkItem href="https://itsasmall.world/c/cardinal-media-server" target="_blank" className={footLink} data-testid="user-menu-community">
                {t('user-menu.community')}
              </MenuLinkItem>
              {linked && (
                <MenuLinkItem href="https://status.cardinalapps.io" target="_blank" className={footLink} data-testid="user-menu-status">
                  {t('user-menu.status')}
                </MenuLinkItem>
              )}
              <MenuLinkItem href="https://cardinalapps.io" target="_blank" className={footLink} data-testid="user-menu-website">
                {menu('user-menu.website')}
              </MenuLinkItem>
            </MenuGroup>
          </MenuContent>
        )
        : (
          <MenuContent align="end" data-testid="user-menu" className="w-[min(calc(100vw-2*var(--cb-space-s)),22.5rem)] origin-(--transform-origin) transition-[opacity,scale] data-starting-style:scale-96 data-ending-style:scale-96 [&_[data-slot=menu-item]]:py-2xs [&_[data-slot=menu-item]]:type-body-s [&_[data-slot=menu-radio-item]]:py-2xs [&_[data-slot=menu-radio-item]]:type-body-s">
            <Section label={t('user-menu.account')} data-testid="user-menu-account">
              <Name testId="user-menu-account-name">{accountName}</Name>
              {accountDetail && <Line>{accountDetail}</Line>}
              {loggingOut && <Line testId="user-menu-busy">{t('user-menu.logging-out')}</Line>}
            </Section>
            {actions}
            {switchUser}
            {cardinalSignIn}
            {logOutItem}
            {children}
            <MenuSeparator />
            <Section label={t('user-menu.server')} data-testid="user-menu-server">
              <Name testId="user-menu-server-name">{server}</Name>
              <Line testId="user-menu-server-detail">{serverDetail}</Line>
              {instance?.kioskMode && <Line testId="user-menu-kiosk">{t('user-menu.kiosk')}</Line>}
            </Section>
            {switchServer}
            <MenuSeparator />
            <Section label={t('user-menu.connection')} data-testid="user-menu-connection" data-route={kind === 'relay' ? 'relay' : 'local'} data-secure={String(secure)}>
              <Line tone="body" testId="user-menu-route"><span className="me-s">{t('user-menu.route')}</span>{route}</Line>
              <Line tone={secure ? 'good' : 'warning'} testId="user-menu-security">
                <span className="me-s">{t('user-menu.security')}</span>{secure ? t('user-menu.secure') : t('user-menu.not-secure')}
              </Line>
              <Line>{url}</Line>
            </Section>
            {elsewhere.length > 0 && (
              <>
                <MenuSeparator />
                <MenuGroup label={t('user-menu.apps')} data-testid="user-menu-apps" className="flex flex-row flex-wrap items-center py-2xs [&>:first-child]:basis-full [&>:first-child]:type-label [&>:first-child]:text-label">
                  {elsewhere.map(({ app, name: appLabel, url: href }) => (
                    <MenuLinkItem key={app} data-testid={`user-menu-app-${app}`} href={href} target={target} className="w-auto flex-none">
                      {appLabel}
                    </MenuLinkItem>
                  ))}
                </MenuGroup>
              </>
            )}
            <MenuSeparator />
            <Section label={t('user-menu.about')} data-testid="user-menu-about">
              <Line testId="user-menu-version">{t('user-menu.version', { app: appName, version })}</Line>
            </Section>
          </MenuContent>
        )}
    </Menu>
  )
}
