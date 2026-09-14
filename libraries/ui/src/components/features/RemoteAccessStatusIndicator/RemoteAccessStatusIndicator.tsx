import { useSelector } from 'react-redux'

import useRemoteAccessConnection from '../../../hooks/useRemoteAccessConnection'
import { settingsSelectors } from '../../../store/slices/settings'
import type { RemoteAccessStatus } from '../../../store/slices/remoteAccess'
import type { ConnectionState } from '../../../store/apis/remoteAccess'

import i18n from './i18n'

import './RemoteAccessStatusIndicator.css'

// The states Cardinal holds a server out of Remote Access with, whatever a negotiation says
const GATE_STATES = ['not_approved', 'suspended'] as const

type GateState = typeof GATE_STATES[number]

export type IndicatorState = Exclude<RemoteAccessStatus, 'idle'> | GateState

// A direct path split by where it goes, for a caller that knows which candidate the walk landed on
export type BadgeState = IndicatorState | 'lan' | 'wan'

const isGateState = (state?: ConnectionState): state is GateState =>
  !!state && (GATE_STATES as readonly string[]).includes(state)

/* A gate outranks the negotiated status: a server the cloud is holding out is unreachable even
   while a stale plan still names a URL. An idle entry is one the hook is about to negotiate, so
   it reads as in-progress. */
export function indicatorState(status: RemoteAccessStatus, state?: ConnectionState): IndicatorState {
  if (isGateState(state)) {
    return state
  }

  return status === 'idle' ? 'negotiating' : status
}

type StatusBadgeProps = {
  state: BadgeState,
  title?: string,
}

// The badge on its own, for a caller that already knows the state rather than a server to negotiate for
export function StatusBadge({ state, title }: StatusBadgeProps) {
  const { lang } = useSelector(settingsSelectors.current)

  return (
    <span className="remote-access-status-indicator" data-status={state} title={title}>
      <span className="indicator-dot" />
      {i18n[`ra-status.${state}`][lang]}
    </span>
  )
}

type RemoteAccessStatusIndicatorProps = {
  instanceId: string,
  matchmakerUrl?: string,
  state?: ConnectionState,
}

/**
 * A small badge showing how a Media Server is reachable through Remote
 * Access: direct, relayed, offline, errored, or held out by Cardinal. Pass
 * `state` when the server's own connection state is known.
 */
function RemoteAccessStatusIndicator({ instanceId, matchmakerUrl, state }: RemoteAccessStatusIndicatorProps) {
  const { status, plan, error } = useRemoteAccessConnection(instanceId, { matchmakerUrl })

  const title = error
    || (plan && plan.kind !== 'offline' ? plan.url : undefined)

  return <StatusBadge state={indicatorState(status, state)} title={title} />
}

export default RemoteAccessStatusIndicator
