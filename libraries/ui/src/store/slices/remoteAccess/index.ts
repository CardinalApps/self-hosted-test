import { createSlice } from '@reduxjs/toolkit'
import type { PayloadAction } from '@reduxjs/toolkit'
import type { ConnectionPlan } from '@cardinalapps/remote-access/src/negotiate'
import type { ResolvedConnection } from '@cardinalapps/remote-access/src/resolve'

import { STORE_KEY } from './constants'

export type RemoteAccessStatus = 'idle' | 'negotiating' | 'direct' | 'relay' | 'offline' | 'error'

export type RemoteAccessEntry = {
  status: RemoteAccessStatus,
  plan?: ConnectionPlan,
  // Where the dial walk actually landed. A plan only ranks candidates; this is the one that answered.
  resolved?: ResolvedConnection,
  error?: string,
  lastFetchedAt?: number,
}

export const initialState: Record<string, RemoteAccessEntry> = {}

// Tracks how to reach each known Media Server, keyed by instanceId
const remoteAccessSlice = createSlice({
  name: STORE_KEY,
  initialState,
  reducers: {
    connectionRequested: (state, { payload }: PayloadAction<{ instanceId: string }>) => {
      state[payload.instanceId] = { ...state[payload.instanceId], status: 'negotiating' }
    },
    connectionResolved: (state, { payload }: PayloadAction<{ instanceId: string, plan: ConnectionPlan }>) => {
      state[payload.instanceId] = {
        status: payload.plan.kind,
        plan: payload.plan,
        lastFetchedAt: Date.now(),
      }
    },
    /* The walk overrides the plan's optimism: a direct plan whose candidates all went unanswered
       is a relay connection, and the status has to say so or the indicator lies about it. */
    connectionWalked: (state, { payload }: PayloadAction<{ instanceId: string, resolved: ResolvedConnection }>) => {
      const entry = state[payload.instanceId]

      if (!entry) {
        return
      }

      entry.resolved = payload.resolved
      entry.status = payload.resolved.kind
    },
    connectionFailed: (state, { payload }: PayloadAction<{ instanceId: string, error: string }>) => {
      state[payload.instanceId] = {
        status: 'error',
        error: payload.error,
        lastFetchedAt: Date.now(),
      }
    },
    connectionInvalidated: (state, { payload }: PayloadAction<{ instanceId: string }>) => {
      delete state[payload.instanceId]
    },
  },
})

// The env module strips a trailing slash from an origin it is given; the matchmaker's relay URL may carry one
const sameOrigin = (a: string, b: string): boolean => a.replace(/\/+$/, '') === b.replace(/\/+$/, '')

export const remoteAccessSelectors = {
  entry: (instanceId: string) => (state): RemoteAccessEntry | undefined => state[STORE_KEY]?.[instanceId],
  /* The walk that landed on an origin, whichever server it was for. A cloud app knows the origin it
     is pointed at but not the instance behind it; this is how it finds the walk's word on the path. */
  walkedTo: (origin: string | null) => (state): ResolvedConnection | undefined => {
    if (!origin) {
      return undefined
    }

    const entries: RemoteAccessEntry[] = Object.values(state[STORE_KEY] ?? {})

    return entries
      .map((entry) => entry.resolved)
      .find((resolved) => resolved && resolved.kind !== 'offline' && sameOrigin(resolved.origin, origin))
  },
}

export const remoteAccessActions = remoteAccessSlice.actions
export default remoteAccessSlice
