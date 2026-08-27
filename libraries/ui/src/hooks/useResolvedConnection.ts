import { useCallback, useEffect, useRef, useState } from 'react'
import {
  resolveConnection,
  shouldRetryDirect,
  DEFAULT_DIRECT_RETRY_INTERVAL_MS,
} from '@cardinalapps/remote-access/src/resolve'
import type { ResolveConnectionOptions, ResolvedConnection } from '@cardinalapps/remote-access/src/resolve'
import type { ConnectionPlan } from '@cardinalapps/remote-access/src/negotiate'

import { useAppDispatch } from './useAppDispatch'
import { useAppSelector } from './useAppSelector'
import useRemoteAccessConnection from './useRemoteAccessConnection'
import { remoteAccessActions, remoteAccessSelectors } from '../store/slices/remoteAccess'
import type { RemoteAccessStatus } from '../store/slices/remoteAccess'

// How often the relay-retry timer wakes up. The interval decides whether it acts.
const RETRY_TICK_MS = 30 * 1000

export type UseResolvedConnection = {
  status: RemoteAccessStatus,
  plan?: ConnectionPlan,
  resolved?: ResolvedConnection,
  error?: string,
  walking: boolean,
  refetch: () => void,
}

export type UseResolvedConnectionOptions = {
  matchmakerUrl?: string,
  // Set to 0 to park on the relay for good.
  directRetryIntervalMs?: number,
  resolveOptions?: ResolveConnectionOptions,
}

/*
 * Negotiates a plan for a Media Server and then dials it, so callers get a URL they can actually
 * send requests to rather than a ranked list of maybes. While the answer is the relay it keeps
 * looking for a direct path in the background and swaps to one the moment it appears — silently,
 * because from the app's side nothing changed but the speed.
 */
export default function useResolvedConnection(
  instanceId: string,
  opts: UseResolvedConnectionOptions = {},
): UseResolvedConnection {
  const {
    matchmakerUrl,
    directRetryIntervalMs = DEFAULT_DIRECT_RETRY_INTERVAL_MS,
    resolveOptions,
  } = opts

  const dispatch = useAppDispatch()
  const negotiation = useRemoteAccessConnection(instanceId, { matchmakerUrl })
  const entry = useAppSelector(remoteAccessSelectors.entry(instanceId))
  const resolved = entry?.resolved
  const [walking, setWalking] = useState(false)
  const walkController = useRef<AbortController | null>(null)

  const walk = useCallback((plan: ConnectionPlan) => {
    if (walkController.current) {
      return
    }

    const controller = new AbortController()
    walkController.current = controller
    setWalking(true)

    resolveConnection(plan, { ...resolveOptions, signal: controller.signal })
      .then((outcome) => {
        if (!controller.signal.aborted) {
          dispatch(remoteAccessActions.connectionWalked({ instanceId, resolved: outcome }))
        }
      })
      // An aborted walk is an unmount, and a failed one leaves the last answer standing.
      .catch(() => undefined)
      .finally(() => {
        if (walkController.current === controller) {
          walkController.current = null
          setWalking(false)
        }
      })
  }, [dispatch, instanceId, resolveOptions])

  useEffect(() => {
    if (instanceId && negotiation.plan && !resolved) {
      walk(negotiation.plan)
    }
  }, [instanceId, negotiation.plan, resolved, walk])

  /* Only a plan that named direct candidates can be upgraded off the relay; a relay-only plan has
     nothing else to dial and re-walking it would just spend requests. */
  useEffect(() => {
    const plan = negotiation.plan

    if (!plan || plan.kind !== 'direct' || resolved?.kind !== 'relay' || directRetryIntervalMs <= 0) {
      return
    }

    const timer = setInterval(() => {
      if (shouldRetryDirect(resolved.attemptedAt, directRetryIntervalMs)) {
        walk(plan)
      }
    }, Math.min(RETRY_TICK_MS, directRetryIntervalMs))

    return () => clearInterval(timer)
  }, [negotiation.plan, resolved, directRetryIntervalMs, walk])

  useEffect(() => {
    return () => {
      walkController.current?.abort()
      walkController.current = null
    }
  }, [])

  return {
    status: negotiation.status,
    plan: negotiation.plan,
    resolved,
    error: negotiation.error,
    walking,
    refetch: negotiation.refetch,
  }
}
