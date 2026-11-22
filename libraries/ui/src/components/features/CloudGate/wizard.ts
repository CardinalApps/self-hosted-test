import type { MiniWizardStepStatus } from '../../interaction/MiniWizard'
import type { Languages } from '../../../types/i18n'

import type { GatePhase } from './phase'
import type { CloudServerOption } from './servers'

import i18n from './i18n'

// The gate's three steps, in the order they are walked.
export const GATE_STEPS = ['login', 'servers', 'connect'] as const

export type GateStepId = typeof GATE_STEPS[number]

export type GateStepStates = Record<GateStepId, MiniWizardStepStatus>

/* The two halves of reaching a server, told apart because they fail differently: a dial that never
   lands is the server's or the network's problem, and a refused login is the account's. */
export type GateConnectionStage = 'dialing' | 'signing-in'

/*
 * How recently a claim has to have been seen for the server to read as active rather than dated.
 * The cloud writes a claim's `lastSeen` when the account signs into an app on that server, not on a
 * heartbeat, so this is the window in which that sign-in is still the thing the user is doing.
 */
export const ACTIVE_NOW_WINDOW_MS = 10 * 60 * 1000

const DAY_MS = 24 * 60 * 60 * 1000

const LOCALES: Record<Languages, string> = { en: 'en-US' }

/*
 * Which of the three steps the gate is on, and what it has behind it. The gate's phase already
 * decides this on its own; all this adds is that a phase belongs to a step, so a failure on the way
 * to a server leaves the steps that succeeded standing rather than replacing the screen.
 */
export const gateStepStates = (phase: GatePhase): GateStepStates => {
  switch (phase) {
    /* Neither reaches the wizard — the gate draws its own blank while it resumes — but a phase
       that fell through to the failure default below would be a lie if one ever did. */
    case 'resuming':
    case 'resuming-connection':
      return { login: 'pending', servers: 'upcoming', connect: 'upcoming' }

    case 'signed-out':
      return { login: 'current', servers: 'upcoming', connect: 'upcoming' }

    case 'loading-servers':
      return { login: 'complete', servers: 'pending', connect: 'upcoming' }

    case 'cloud-unreachable':
    case 'no-servers':
    case 'picking':
      return { login: 'complete', servers: 'current', connect: 'upcoming' }

    case 'connecting':
      return { login: 'complete', servers: 'complete', connect: 'pending' }

    case 'ready':
      return { login: 'complete', servers: 'complete', connect: 'complete' }

    // Every remaining phase is a GateFailure, which is the connection step having something to say.
    default:
      return { login: 'complete', servers: 'complete', connect: 'current' }
  }
}

const startOfDay = (ms: number): number => {
  const date = new Date(ms)
  date.setHours(0, 0, 0, 0)
  return date.getTime()
}

// Whole days as a calendar counts them, so an evening and the next morning are a day apart.
const daysBetween = (from: number, to: number): number =>
  Math.round((startOfDay(to) - startOfDay(from)) / DAY_MS)

const shortDate = (ms: number, lang: Languages): string =>
  new Date(ms).toLocaleDateString(LOCALES[lang], { month: 'short', day: 'numeric' })

/*
 * The trailing note on a server's row. Relative and absolute together: how long ago is what the
 * user is judging by, and the date is what they check it against.
 */
export const formatServerMeta = (
  server: CloudServerOption,
  lang: Languages,
  now: number = Date.now(),
): string => {
  if (server.demo) {
    return i18n['cloud-gate.servers.meta.demo'][lang]
  }

  if (!server.connectable) {
    return i18n['cloud-gate.servers.meta.unreachable'][lang]
  }

  const seen = server.lastSeen ? Date.parse(server.lastSeen) : NaN

  if (Number.isNaN(seen)) {
    return i18n['cloud-gate.servers.meta.never-seen'][lang]
  }

  if (now - seen < ACTIVE_NOW_WINDOW_MS) {
    return i18n['cloud-gate.servers.meta.active-now'][lang]
  }

  const days = daysBetween(seen, now)

  let relative = i18n['cloud-gate.servers.meta.relative-days'][lang].replace('{days}', String(days))

  if (days <= 0) {
    relative = i18n['cloud-gate.servers.meta.relative-today'][lang]
  } else if (days === 1) {
    relative = i18n['cloud-gate.servers.meta.relative-yesterday'][lang]
  }

  return i18n['cloud-gate.servers.meta.last-seen'][lang]
    .replace('{relative}', relative)
    .replace('{date}', shortDate(seen, lang))
}
