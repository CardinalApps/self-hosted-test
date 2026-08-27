import { createListenerMiddleware } from '@reduxjs/toolkit'

import { cloudBackupsApi } from '../../../apis/cloudBackups'

/*
 * Backup and restore runs are jobs, and everything the Secure Backups card and its Status drawer
 * report about them — the last snapshot, the next run, the size and file counts, whether a run is
 * in progress — is cached RTK Query data that only the server changes. Nothing here can know a run
 * has ended by asking, so the job's own end-of-run event is what stands in for it.
 */

// The job types whose runs move what the backup surfaces show
const BACKUP_JOB_TYPES = ['cloud_backup', 'cloud_restore']

/*
 * Every cache the Status section and the card's summary rows read. `Backups.Config` is in here
 * because a finished run writes `lastRunAt` and `lastSnapshotAt` onto the backup itself, which is
 * what the card's own rows are painted from.
 */
export const BACKUP_QUERY_TAGS = ['Backups.Config', 'Backups.Status', 'Backups.Snapshots'] as const

/*
 * A run reaching its end arrives as `job.completed` whether it succeeded or errored — the server
 * emits that one event for both. A cancellation is the third way a run ends and arrives instead as
 * `job.cancel`, already written to the row it carries.
 */
const SETTLED_EVENTS = ['sse/job.completed', 'sse/job.cancel']

type SettledJob = { type?: unknown }

/**
 * The backup job type an event says has just settled, or null for anything that is not the end of
 * a backup run. Progress ticks and start events are deliberately not transitions: reacting to one
 * would refetch every few seconds without ever meaning something had changed.
 */
export function settledBackupJobType(action: { type?: string, payload?: unknown }): string | null {
  if (!SETTLED_EVENTS.includes(action?.type ?? '')) {
    return null
  }

  // `job.completed` wraps the row it updated; `job.cancel` carries the row itself
  const wrapped = (action.payload as { updated?: unknown } | null)?.updated
  const job = (wrapped ?? action.payload) as SettledJob | null

  const jobType = typeof job?.type === 'string' ? job.type : null

  return jobType && BACKUP_JOB_TYPES.includes(jobType) ? jobType : null
}

const sseBackupJobSettledMiddleware = createListenerMiddleware()

sseBackupJobSettledMiddleware.startListening({
  predicate: (action) => {
    return !!settledBackupJobType(action as { type?: string, payload?: unknown })
  },
  effect: async (action, listenerApi) => {
    listenerApi.dispatch(cloudBackupsApi.util.invalidateTags([...BACKUP_QUERY_TAGS]))
  },
})

export default sseBackupJobSettledMiddleware
