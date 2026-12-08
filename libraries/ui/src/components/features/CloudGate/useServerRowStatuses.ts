import { useCallback, useEffect, useMemo, useState } from 'react'

import { CloudService, getCloudServiceURL } from '@cardinalapps/topology/src/cloudEdge'

import { getMode } from '../../../lib/env/mode'

import { defaultRowProbeDeps, probeServerRow, runLimited, ROW_PROBE_CONCURRENCY } from './rowProbe'
import type { RowProbe, RowProbeDeps } from './rowProbe'
import type { CloudServerOption } from './servers'

export type UseServerRowStatusesOptions = {
  matchmakerUrl?: string,
  app?: string,
  // Off while there is no list on screen to badge.
  enabled?: boolean,
  concurrency?: number,
  deps?: RowProbeDeps,
}

export type ServerRowStatuses = {
  // Keyed by instance id. A row not in here yet is still waiting its turn, which reads as checking.
  probes: Record<string, RowProbe>,
  // Checks every row again, cancelling a round still in flight.
  refresh: () => void,
}

const CHECKING: RowProbe = { status: 'checking' }

/*
 * The live status of every row, checked in parallel a few at a time. A new list (a re-fetch, a
 * server joining or leaving the account) starts a new round and cancels the old one, as does an
 * unmount, so no answer lands on a list that has moved on.
 */
export default function useServerRowStatuses(
  servers: CloudServerOption[],
  { matchmakerUrl, app, enabled = true, concurrency = ROW_PROBE_CONCURRENCY, deps }: UseServerRowStatusesOptions = {},
): ServerRowStatuses {
  const [probes, setProbes] = useState<Record<string, RowProbe>>({})
  const [round, setRound] = useState(0)

  // A list fetched again with the same rows is the same list: nothing about them needs checking twice.
  const signature = servers.map((server) => `${server.instanceId}:${server.connectable ? 1 : 0}:${server.demo ? 1 : 0}`).join('|')
  const rows = useMemo(() => servers, [signature])

  const probeDeps = useMemo(
    () => deps ?? defaultRowProbeDeps({ matchmakerUrl: matchmakerUrl ?? getCloudServiceURL(getMode(), CloudService.REMOTE_ACCESS), app }),
    [deps, matchmakerUrl, app],
  )

  useEffect(() => {
    if (!enabled || !rows.length) {
      setProbes({})
      return
    }

    const controller = new AbortController()
    setProbes(Object.fromEntries(rows.map((server) => [server.instanceId, CHECKING])))

    runLimited(rows, concurrency, async (server) => {
      const probe = await probeServerRow(server, probeDeps, controller.signal)

      if (!controller.signal.aborted) {
        setProbes((current) => ({ ...current, [server.instanceId]: probe }))
      }
    }, controller.signal)

    return () => controller.abort()
  }, [rows, enabled, concurrency, probeDeps, round])

  const refresh = useCallback(() => setRound((current) => current + 1), [])

  return { probes, refresh }
}
