import { StringList } from '../../../types/i18n'

const i18n: StringList = {
  "cloud-gate.step.login": {
    "en": "1. Login",
  },
  "cloud-gate.step.servers": {
    "en": "2. Server Selection",
  },
  "cloud-gate.step.connect": {
    "en": "3. Establish Connection",
  },
  "cloud-gate.landing.tagline": {
    "en": "Sign in to connect to your self-hosted Media Server.",
  },
  "cloud-gate.landing.sign-in": {
    "en": "Sign in with Cardinal",
  },
  "cloud-gate.landing.demo": {
    "en": "Launch demo",
  },
  "cloud-gate.resuming": {
    "en": "Authenticating...",
  },
  "cloud-gate.login.summary": {
    "en": "Success: {name}",
  },
  "cloud-gate.login.summary-unnamed": {
    "en": "Success",
  },
  "cloud-gate.servers.loading": {
    "en": "Looking for your servers...",
  },
  "cloud-gate.servers.summary": {
    "en": "Chose {server}",
  },
  "cloud-gate.servers.auto-summary": {
    "en": "{server}, the only server on this account",
  },
  "cloud-gate.servers.meta.active-now": {
    "en": "[Active now]",
  },
  "cloud-gate.servers.meta.last-seen": {
    "en": "[Last seen {relative}, {date}]",
  },
  "cloud-gate.servers.meta.relative-today": {
    "en": "today",
  },
  "cloud-gate.servers.meta.relative-yesterday": {
    "en": "yesterday",
  },
  "cloud-gate.servers.meta.relative-days": {
    "en": "{days} days ago",
  },
  "cloud-gate.servers.meta.never-seen": {
    "en": "[Not seen yet]",
  },
  "cloud-gate.servers.meta.unreachable": {
    "en": "[Not reachable]",
  },
  "cloud-gate.servers.meta.demo": {
    "en": "[Public demo]",
  },
  "cloud-gate.demo.name": {
    "en": "Cardinal Demo",
  },
  "cloud-gate.no-servers.title": {
    "en": "No servers yet",
  },
  "cloud-gate.no-servers.body": {
    "en": "Sign into a Cardinal app on your own Media Server once, with this same account, and it will show up here.",
  },
  "cloud-gate.connect.dialing": {
    "en": "Reaching {server}...",
  },
  "cloud-gate.connect.signing-in": {
    "en": "Signing in to {server}...",
  },
  "cloud-gate.connect.summary": {
    "en": "Connected to {server}",
  },
  "cloud-gate.server-offline.title": {
    "en": "Cannot connect to {server}",
  },
  "cloud-gate.server-offline.body": {
    "en": "Cardinal's cloud could not connect to your self-hosted Media Server. You may be able to find help on the <a href='https://help.cardinalapps.io/guides/cloud-services/remote-access/troubleshooting' target='_blank'>Troubleshooting Guide</a>.",
  },
  "cloud-gate.relay-quota.title": {
    "en": "Relay data used up",
  },
  "cloud-gate.relay-quota.body": {
    "en": "This account's relay allowance is spent for now. A direct connection to the server still works, and the allowance resets on its own.",
  },
  "cloud-gate.relay-limit.title": {
    "en": "Too many relayed sessions",
  },
  "cloud-gate.relay-limit.body": {
    "en": "The server already has as many relayed sessions open as it can hold. Close one of the others and try again.",
  },
  "cloud-gate.unlinked.title": {
    "en": "This account is not linked on that server",
  },
  "cloud-gate.unlinked.body": {
    "en": "Link your Cardinal account to a user on {server} from that server's Admin app, or use the app the server hosts itself.",
  },
  "cloud-gate.cloud-unreachable.title": {
    "en": "Cardinal is not reachable",
  },
  "cloud-gate.cloud-unreachable.body": {
    "en": "Your server list could not be loaded. This is on Cardinal's side, not yours.",
  },
  "cloud-gate.connect-error.title": {
    "en": "Could not connect",
  },
  "cloud-gate.connect-error.body": {
    "en": "Something went wrong on the way to {server}.",
  },
  "cloud-gate.action.retry": {
    "en": "Try again",
  },
  "cloud-gate.action.choose-another": {
    "en": "Choose another server",
  },
  "cloud-gate.action.back": {
    "en": "Back",
  },
  "cloud-gate.sign-in-refused.title": {
    "en": "Could not sign in",
  },
  "cloud-gate.sign-in-refused.body": {
    "en": "{server} did not accept that account. Check the username and password, or choose someone else.",
  },
  "cloud-gate.list.title": {
    "en": "Choose a server",
  },
  "cloud-gate.list.sign-in": {
    "en": "Sign in with Cardinal",
  },
  "cloud-gate.section.mine": {
    "en": "My servers",
  },
  "cloud-gate.section.public": {
    "en": "Public",
  },
  "cloud-gate.mine.bootstrapping": {
    "en": "Checking your Cardinal account...",
  },
  "cloud-gate.mine.signed-out": {
    "en": "Sign in with Cardinal to see your Media Servers.",
  },
  "cloud-gate.mine.loading": {
    "en": "Getting your servers from Cardinal...",
  },
  "cloud-gate.mine.host-your-own": {
    "en": "Host your own Cardinal Media Server for free.",
  },
  "cloud-gate.row.current": {
    "en": "Current",
  },
  "cloud-gate.row.hosted-by": {
    "en": "Hosted by {owner}",
  },
  "cloud-gate.row.user": {
    "en": "User: {name}",
  },
  "cloud-gate.row.path.direct": {
    "en": "Direct",
  },
  "cloud-gate.row.path.relay": {
    "en": "Remote Access relay",
  },
  "cloud-gate.row.switch-user": {
    "en": "Switch user",
  },
  "cloud-gate.row.status.checking": {
    "en": "Checking...",
  },
  "cloud-gate.row.status.on-this-network": {
    "en": "On this network",
  },
  "cloud-gate.row.status.reachable": {
    "en": "Reachable",
  },
  "cloud-gate.row.status.remote-access": {
    "en": "Via Remote Access",
  },
  "cloud-gate.row.status.relay-quota": {
    "en": "Relay data used up",
  },
  "cloud-gate.row.status.relay-limit": {
    "en": "Relay full",
  },
  "cloud-gate.row.status.offline": {
    "en": "Offline",
  },
  "cloud-gate.row.status.not-responding": {
    "en": "Not responding",
  },
  "cloud-gate.row.status.no-remote-access": {
    "en": "No Remote Access",
  },
  "cloud-gate.row.status.unknown": {
    "en": "Status unknown",
  },
  "cloud-gate.whos-watching.title": {
    "en": "Who's watching?",
  },
  "cloud-gate.whos-watching.cardinal": {
    "en": "Cardinal account",
  },
  "cloud-gate.whos-watching.guest": {
    "en": "Guest",
  },
  "cloud-gate.whos-watching.sign-in": {
    "en": "Sign in with username and password",
  },
  "cloud-gate.whos-watching.username": {
    "en": "Username",
  },
  "cloud-gate.whos-watching.password": {
    "en": "Password",
  },
  "cloud-gate.whos-watching.submit": {
    "en": "Sign in",
  },
  "cloud-gate.whos-watching.last": {
    "en": "Last watched here",
  },
  "cloud-gate.whos-watching.continue-as": {
    "en": "Continue as {name}",
  },
  "cloud-gate.whos-watching.signing-in": {
    "en": "Signing in as {name}...",
  },
  "cloud-gate.list.lead": {
    "en": "Your Media Servers, and the public demo.",
  },
  "cloud-gate.list.signed-in-as": {
    "en": "Signed in as {name}",
  },
  "cloud-gate.list.loading-screen": {
    "en": "Reconnecting to {server}...",
  },
  "cloud-gate.mine.retry": {
    "en": "Try again",
  },
  "cloud-gate.mine.host-your-own.link": {
    "en": "Learn how",
  },
  "cloud-gate.server-offline.summary": {
    "en": "Cardinal's cloud couldn't reach {server}. Check that it's switched on and that Remote Access is set up.",
  },
  "cloud-gate.server-offline.help": {
    "en": "Remote Access troubleshooting",
  },
  "cloud-gate.row.open": {
    "en": "Open {server}",
  },
  "cloud-gate.row.switch-user-on": {
    "en": "Switch user on {server}",
  },
  "cloud-gate.row.demo": {
    "en": "Public demo",
  },
  "cloud-gate.row.unnamed": {
    "en": "Media Server",
  },
  "cloud-gate.row.choose-someone": {
    "en": "Choose someone else",
  },
  "cloud-gate.row.status-label": {
    "en": "Status",
  },
  "cloud-gate.sso.open": {
    "en": "Finish signing in in the Cardinal window.",
  },
  "cloud-gate.sso.blocked.title": {
    "en": "The sign-in window was blocked",
  },
  "cloud-gate.sso.blocked.body": {
    "en": "Your browser stopped the Cardinal sign-in window from opening. Allow pop-ups for this site, then try again.",
  },
  "cloud-gate.sso.failed.title": {
    "en": "Couldn't start signing in",
  },
  "cloud-gate.sso.failed.body": {
    "en": "Cardinal didn't answer just now. Try again in a moment.",
  },
  "cloud-gate.whos-watching.description": {
    "en": "On {server}",
  },
  "cloud-gate.whos-watching.close": {
    "en": "Close",
  },
  "cloud-gate.whos-watching.back": {
    "en": "Back",
  },
  "cloud-gate.whos-watching.checking-guest": {
    "en": "Checking for a Guest account...",
  },
  "cloud-gate.whos-watching.username-required": {
    "en": "Enter a username.",
  },
  "cloud-gate.whos-watching.local": {
    "en": "Local account",
  },
}

export default i18n
