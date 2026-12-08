import { useMemo, useState } from 'react'

import { demoServerOption } from './demo'
import { hasResumableSession, recallServer, recallServerUsers } from './memory'
import { buildServerList, rowAction } from './serverList'
import type { RowAction, ServerListSections, ServerRow } from './serverList'
import useServerRowStatuses from './useServerRowStatuses'
import type { RowProbeDeps } from './rowProbe'
import type { CloudGateRuntime } from './useCloudGateRuntime'

export type UseServerListOptions = {
  matchmakerUrl?: string,
  // Swaps the network behind the row checks, for stories and tests.
  probeDeps?: RowProbeDeps,
}

export type ServerListModel = {
  sections: ServerListSections,
  // Choosing a row: connect as its last user, open "Who's watching", or ask the cloud again.
  choose: (row: ServerRow) => RowAction,
  // The row whose "Who's watching" panel is open.
  whosWatchingFor?: ServerRow,
  openWhosWatching: (row: ServerRow) => void,
  closeWhosWatching: () => void,
  refreshStatuses: () => void,
}

/*
 * The server list over the gate's runtime: its sections and rows, each row's live check, and what
 * choosing one does. Not used by the legacy wizard, which lists servers its own way.
 */
export default function useServerList(runtime: CloudGateRuntime, { matchmakerUrl, probeDeps }: UseServerListOptions = {}): ServerListModel {
  const [whosWatchingId, setWhosWatchingId] = useState<string>()
  const demo = useMemo(() => runtime.demoAvailable ? demoServerOption(runtime.lang) : undefined, [runtime.demoAvailable, runtime.lang])

  const checked = useMemo(
    () => [...(runtime.session === 'signed-in' ? runtime.servers : []), ...(demo ? [demo] : [])],
    [runtime.session, runtime.servers, demo],
  )

  const { probes, refresh } = useServerRowStatuses(checked, {
    matchmakerUrl,
    app: runtime.app,
    enabled: runtime.phase === 'choosing',
    deps: probeDeps,
  })

  const sections = buildServerList({
    session: runtime.session,
    serversState: runtime.serversState,
    servers: runtime.servers,
    demo,
    probes,
    usersOf: recallServerUsers,
    currentInstanceId: runtime.currentInstanceId,
    selectedInstanceId: runtime.selected?.instanceId,
    connection: runtime.connection,
    stage: runtime.stage,
    failure: runtime.failure,
  })

  const rows = [...sections.mine.rows, ...sections.public.rows]

  const choose = (row: ServerRow): RowAction => {
    const action = rowAction(row, {
      cloudSignedIn: runtime.session === 'signed-in',
      sessionLive: hasResumableSession,
      rememberedInstanceId: recallServer(),
    })

    if (action.kind === 'reload') {
      runtime.loadServers()
    } else if (action.kind === 'connect') {
      setWhosWatchingId(undefined)
      runtime.connect(row.server, action.identity)
    } else if (action.kind === 'choose-user') {
      setWhosWatchingId(row.instanceId)
    }

    return action
  }

  return {
    sections,
    choose,
    whosWatchingFor: rows.find((row) => row.instanceId === whosWatchingId),
    openWhosWatching: (row) => setWhosWatchingId(row.instanceId),
    closeWhosWatching: () => setWhosWatchingId(undefined),
    refreshStatuses: refresh,
  }
}
