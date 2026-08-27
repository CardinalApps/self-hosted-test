import { describe, it, expect, beforeEach } from 'vitest'
import { configureStore } from '@reduxjs/toolkit'
import type { Middleware, UnknownAction } from '@reduxjs/toolkit'

import { baseMediaServerApi } from '../../../apis/baseMediaServerApi'

import sseBackupJobSettledMiddleware, { BACKUP_QUERY_TAGS, settledBackupJobType } from './sseBackupJobSettled'

/*
 * The Secure Backups card and its Status drawer read caches that only a finished run changes, and
 * the run finishes on the server. These pin the one signal that stands in for it.
 */

const completed = (job: Record<string, unknown>) => ({
  type: 'sse/job.completed',
  payload: { updated: job },
})

const canceled = (job: Record<string, unknown>) => ({
  type: 'sse/job.cancel',
  payload: job,
})

describe('settledBackupJobType', () => {
  it('reads the type out of a finished run', () => {
    expect(settledBackupJobType(completed({ jobId: 'j-1', type: 'cloud_backup', status: 'completed' })))
      .toBe('cloud_backup')
  })

  // A run that ends badly still ends, and the drawer has to stop reporting it as in progress
  it('reads a run that errored the same as one that succeeded', () => {
    expect(settledBackupJobType(completed({ jobId: 'j-1', type: 'cloud_backup', status: 'errored' })))
      .toBe('cloud_backup')
  })

  // The cancel event carries the row itself rather than wrapping it, and the row is already written
  it('reads a canceled run, whose event carries the job unwrapped', () => {
    expect(settledBackupJobType(canceled({ jobId: 'j-1', type: 'cloud_restore', status: 'canceled' })))
      .toBe('cloud_restore')
  })

  it('ignores a run of some other kind of job', () => {
    expect(settledBackupJobType(completed({ jobId: 'j-1', type: 'photo_thumbnails', status: 'completed' })))
      .toBeNull()
  })

  /* Progress ticks arrive constantly while a run is going. Reacting to one would refetch every few
     seconds and never once mean anything had changed. */
  it('ignores progress, which is not a transition', () => {
    expect(settledBackupJobType({
      type: 'sse/job.current_progress',
      payload: { progress: { 'j-1': 12 } },
    })).toBeNull()
  })

  it('ignores a run that has only just started', () => {
    expect(settledBackupJobType({
      type: 'sse/job.started',
      payload: { jobId: 'j-1', type: 'cloud_backup', status: 'running' },
    })).toBeNull()
  })

  it('ignores an event carrying nothing it can read', () => {
    expect(settledBackupJobType({ type: 'sse/job.completed', payload: null })).toBeNull()
    expect(settledBackupJobType({ type: 'sse/job.completed', payload: { updated: false } })).toBeNull()
  })
})

describe('the middleware', () => {
  let dispatched: UnknownAction[]

  const record: Middleware = () => (next) => (action) => {
    dispatched.push(action as UnknownAction)
    return next(action)
  }

  const store = () => configureStore({
    reducer: { [baseMediaServerApi.reducerPath]: baseMediaServerApi.reducer },
    middleware: (getDefaultMiddleware) => getDefaultMiddleware()
      .concat(sseBackupJobSettledMiddleware.middleware)
      .concat(baseMediaServerApi.middleware)
      .concat(record),
  })

  const invalidations = () => dispatched
    .filter((action) => action.type === `${baseMediaServerApi.reducerPath}/invalidateTags`)
    .map((action) => (action as unknown as { payload: string[] }).payload)

  beforeEach(() => {
    dispatched = []
  })

  it('invalidates everything the backup surfaces read when a run finishes', () => {
    store().dispatch(completed({ jobId: 'j-1', type: 'cloud_backup', status: 'completed' }))

    expect(invalidations()).toEqual([BACKUP_QUERY_TAGS])
  })

  it('covers the card summary as well as the status and the snapshots', () => {
    expect(BACKUP_QUERY_TAGS).toEqual(
      expect.arrayContaining(['Backups.Config', 'Backups.Status', 'Backups.Snapshots']),
    )
  })

  it('invalidates once a restore finishes too', () => {
    store().dispatch(completed({ jobId: 'j-1', type: 'cloud_restore', status: 'completed' }))

    expect(invalidations()).toHaveLength(1)
  })

  it('leaves the caches alone for a job that is not a backup run', () => {
    store().dispatch(completed({ jobId: 'j-1', type: 'generate_waveforms', status: 'completed' }))

    expect(invalidations()).toEqual([])
  })

  it('leaves the caches alone while a run is only making progress', () => {
    const configured = store()

    configured.dispatch({ type: 'sse/job.current_progress', payload: { progress: { 'j-1': 3 } } })
    configured.dispatch({ type: 'sse/job.current_progress', payload: { progress: { 'j-1': 9 } } })

    expect(invalidations()).toEqual([])
  })

  it('invalidates once per run that settles, not once per event seen', () => {
    const configured = store()

    configured.dispatch({ type: 'sse/job.started', payload: { jobId: 'j-1', type: 'cloud_backup' } })
    configured.dispatch({ type: 'sse/job.current_progress', payload: { progress: { 'j-1': 50 } } })
    configured.dispatch(completed({ jobId: 'j-1', type: 'cloud_backup', status: 'completed' }))

    expect(invalidations()).toHaveLength(1)
  })
})
