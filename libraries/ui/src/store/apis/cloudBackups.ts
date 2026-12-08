import queryParams from '../../lib/net/queryParams'
import { isServiceAccessRefusal, SERVICE_ACCESS_REQUIRED_CODE } from '../../lib/auth/serviceAccess'

import { baseMediaServerApi } from './baseMediaServerApi'

/*
 * Display data only — the switches keep reading the settings slice. What this api answers with
 * paints the rows and the drawers; whether cloud backups are on is a setting, never a field of a
 * query response.
 */

/* Mirrors the Media Server's backup module. Hand-mirrored rather than imported: this package does
   not depend on the backups library, the same way it mirrors the connect SDK. */
export type StorageClass = 'standard' | 'long_term'
export type BackupTarget = 'cardinal'
export type ScheduleUnit = 'hour' | 'day' | 'week' | 'month'

export type BackupConfigView = {
  backupConfigId: string,
  name: string,
  target: BackupTarget,
  scheduleEvery: number,
  scheduleUnit: ScheduleUnit,
  scheduleTimeOfDay: string | null,
  libraryIds: string[],
  sections: { music: boolean, photos: boolean },
  storageClass: StorageClass,
  encrypted: boolean,
  enabled: boolean,
  lastRunAt: string | null,
  nextRunAt: string | null,
  lastSnapshotAt: string | null,
}

export type BackupJobView = {
  jobId: string,
  type: string,
  status: string,
  completedTasks: number,
  totalTasks: number,
  errorMessage: string | null,
  completedAt: string | null,
}

export type BackupStatusView = {
  backupConfigId: string,
  enabled: boolean,
  encrypted: boolean,
  storageClass: StorageClass,
  lastRunAt: string | null,
  nextRunAt: string | null,
  lastSnapshotAt: string | null,
  /* Whether the server holds the key to its own encrypted backup. A restore only has to ask for the
     passphrase when it does not. */
  rootKeyPresent: boolean,
  currentJob: BackupJobView | null,
  lastJob: BackupJobView | null,
}

export type SnapshotView = {
  snapshotId: string,
  committedAt: string,
  totalLogicalBytes: number,
  fileCount: number,
  bytesAdded: number,
}

// The backup service pages its snapshots and the Media Server hands that page back as it came
export type SnapshotPage = {
  snapshots: SnapshotView[],
  total: number,
  limit: number,
  offset: number,
}

type WireDate = string | Date | null | undefined

export type RawBackupConfig = {
  backupConfigId: string,
  name: string,
  target: BackupTarget,
  scheduleEvery: number,
  scheduleUnit: ScheduleUnit,
  scheduleTimeOfDay?: string | null,
  libraryIds?: string[] | null,
  sectionMusic: boolean,
  sectionPhotos: boolean,
  encrypted: boolean,
  storageClass: StorageClass,
  enabled: boolean,
  lastRunAt?: WireDate,
  nextRunAt?: WireDate,
  lastSnapshotAt?: WireDate,
}

type RawBackupJob = Omit<BackupJobView, 'completedAt'> & { completedAt?: WireDate }

export type RawBackupStatus = Omit<BackupStatusView, 'lastRunAt' | 'nextRunAt' | 'lastSnapshotAt' | 'rootKeyPresent' | 'currentJob' | 'lastJob'> & {
  rootKeyPresent?: boolean,
  lastRunAt?: WireDate,
  nextRunAt?: WireDate,
  lastSnapshotAt?: WireDate,
  currentJob: RawBackupJob | null,
  lastJob: RawBackupJob | null,
}

export type RawSetupResult = {
  config: RawBackupConfig,
  recoveryKit?: string,
}

export type BackupSetupResult = {
  config: BackupConfigView,
}

export type CreateBackupConfigRequest = {
  name: string,
  target?: BackupTarget,
  scheduleEvery: number,
  scheduleUnit: ScheduleUnit,
  scheduleTimeOfDay?: string,
  libraryIds?: string[],
  sectionMusic?: boolean,
  sectionPhotos?: boolean,
  encrypted?: boolean,
  passphrase?: string,
  storageClass?: StorageClass,
  enabled?: boolean,
}

/* No `storageClass` and no `encrypted`: both decide how the bytes already in the cloud were
   written, so the server refuses to change them and the request type refuses to express it. */
export type UpdateBackupConfigRequest = {
  backupConfigId: string,
  changes: {
    name?: string,
    scheduleEvery?: number,
    scheduleUnit?: ScheduleUnit,
    scheduleTimeOfDay?: string | null,
    libraryIds?: string[],
    sectionMusic?: boolean,
    sectionPhotos?: boolean,
    enabled?: boolean,
  },
}

/*
 * How the stored data goes when a backup is reset. `scheduled` is the ordinary answer and carries
 * the date the backup service will drop the bytes; `immediate` is what a backup that never finished
 * a run gets, where there was never anything stored to wait on.
 */
export type ResetOutcome = 'scheduled' | 'immediate'

export type BackupResetResult = {
  outcome: ResetOutcome,
  deleteAt: string | null,
}

/*
 * `service_access_required`, `account_suspended`, `server_slots_exhausted` and `instance_mismatch`
 * (the owner has to sign in to this server again) are the cloud IDP's,
 * reaching the browser as the Media Server's own 403. The rest are the backup service's refusal
 * reasons, arriving on the proxied routes in that service's shape. `cloud_unreachable` is this
 * server's report that it could not reach the cloud at all.
 */
export type BackupsErrorCode =
  | 'service_access_required'
  | 'account_suspended'
  | 'server_slots_exhausted'
  | 'instance_mismatch'
  | 'suspended'
  | 'access_denied'
  | 'over_quota'
  | 'tier_excluded'
  | 'no_coverage'
  | 'quota_unavailable'
  | 'wrong_passphrase'
  | 'cloud_unreachable'
  | 'unknown'

export type BackupsErrorInfo = {
  status: number | null,
  code: BackupsErrorCode,
}

const BACKUPS_ERROR_CODES: string[] = [
  SERVICE_ACCESS_REQUIRED_CODE,
  'account_suspended',
  'server_slots_exhausted',
  'instance_mismatch',
  'suspended',
  'access_denied',
  'over_quota',
  'tier_excluded',
  'no_coverage',
  'quota_unavailable',
  'wrong_passphrase',
]

/*
 * Reads a backup refusal out of an RTK Query error. Nest owns the 400 and the 409, and their
 * bodies carry the HTTP status text in `error` rather than any code — which is why a body is only
 * trusted where it names a code this api actually defines. The backup service's own refusals are
 * the one exception: it marks them with `refused` and puts the reason in its own field, so the
 * marker is read as a marker and never as a code itself.
 */
export function parseBackupsError(error: unknown): BackupsErrorInfo {
  const status = (error as { status?: unknown })?.status
  const httpStatus = typeof status === 'number' ? status : null
  const data = (error as { data?: unknown })?.data
  const body = data && typeof data === 'object' ? data as Record<string, unknown> : undefined

  const code = typeof body?.code === 'string' ? body.code : null

  if (code && BACKUPS_ERROR_CODES.includes(code)) {
    return { status: httpStatus, code: code as BackupsErrorCode }
  }

  if (body?.error === 'refused') {
    const reason = typeof body.reason === 'string' ? body.reason : null

    if (reason && BACKUPS_ERROR_CODES.includes(reason)) {
      return { status: httpStatus, code: reason as BackupsErrorCode }
    }
  }

  // The access gate starts at the cloud IDP and is folded into a message on the way through
  if (isServiceAccessRefusal(error)) {
    return { status: httpStatus, code: SERVICE_ACCESS_REQUIRED_CODE as BackupsErrorCode }
  }

  if (httpStatus === 502) {
    return { status: httpStatus, code: 'cloud_unreachable' }
  }

  return { status: httpStatus, code: 'unknown' }
}

function asIsoString(value: WireDate): string | null {
  if (!value) {
    return null
  }

  return value instanceof Date ? value.toISOString() : value
}

export function toBackupConfigView(raw: RawBackupConfig): BackupConfigView {
  return {
    backupConfigId: raw.backupConfigId,
    name: raw.name,
    target: raw.target,
    scheduleEvery: raw.scheduleEvery,
    scheduleUnit: raw.scheduleUnit,
    scheduleTimeOfDay: raw.scheduleTimeOfDay ?? null,
    libraryIds: raw.libraryIds ?? [],
    sections: { music: raw.sectionMusic, photos: raw.sectionPhotos },
    storageClass: raw.storageClass,
    encrypted: raw.encrypted,
    enabled: raw.enabled,
    lastRunAt: asIsoString(raw.lastRunAt),
    nextRunAt: asIsoString(raw.nextRunAt),
    lastSnapshotAt: asIsoString(raw.lastSnapshotAt),
  }
}

function toBackupJobView(raw: RawBackupJob | null): BackupJobView | null {
  return raw ? { ...raw, completedAt: asIsoString(raw.completedAt) } : null
}

export function toBackupStatusView(raw: RawBackupStatus): BackupStatusView {
  return {
    backupConfigId: raw.backupConfigId,
    enabled: raw.enabled,
    encrypted: raw.encrypted,
    storageClass: raw.storageClass,
    lastRunAt: asIsoString(raw.lastRunAt),
    nextRunAt: asIsoString(raw.nextRunAt),
    lastSnapshotAt: asIsoString(raw.lastSnapshotAt),
    /* A server too old to answer this is one that cannot have been asked to hold a key, and the
       passphrase prompt is the safe reading of an absent answer either way. */
    rootKeyPresent: raw.rootKeyPresent === true,
    currentJob: toBackupJobView(raw.currentJob),
    lastJob: toBackupJobView(raw.lastJob),
  }
}

/* The model allows several backups per server; the v1 UI configures one, and an empty list is how
   "not set up yet" arrives — so the caller branches on data rather than on an error. */
export function firstBackupConfig(raw: RawBackupConfig[] | null | undefined): BackupConfigView | null {
  return raw?.length ? toBackupConfigView(raw[0]) : null
}

/*
 * The recovery kit is readable exactly once, at setup, and the cache it would otherwise land in is
 * persisted to localStorage with the rest of the store. So it is lifted out of the response before
 * the cache ever sees it and held here for the one render that shows it to the user.
 */
let pendingRecoveryKit: string | null = null

export function stripRecoveryKit(raw: RawSetupResult): BackupSetupResult {
  pendingRecoveryKit = raw.recoveryKit ?? null

  return { config: toBackupConfigView(raw.config) }
}

export function takeRecoveryKit(): string | null {
  const kit = pendingRecoveryKit

  pendingRecoveryKit = null

  return kit
}

export const cloudBackupsApi = baseMediaServerApi
  .enhanceEndpoints({
    addTagTypes: ['Backups.Config', 'Backups.Snapshots', 'Backups.Status'],
  })
  .injectEndpoints({
    endpoints: (builder) => ({
      getBackupConfig: builder.query<BackupConfigView | null, void>({
        query: () => queryParams('/backups'),
        transformResponse: firstBackupConfig,
        providesTags: ['Backups.Config'],
      }),

      /* Setting one up mints this server's backup credential with the admin's cloud account, so it
         needs the cloud JWT. It rides along automatically as the CardinalTolkien header whenever
         the user is logged into the cloud. */
      createBackupConfig: builder.mutation<BackupSetupResult, CreateBackupConfigRequest>({
        query: (body) => ({
          url: '/backups',
          method: 'POST',
          body,
        }),
        transformResponse: stripRecoveryKit,
        invalidatesTags: ['Backups.Config', 'Backups.Status'],
      }),

      updateBackupConfig: builder.mutation<BackupConfigView, UpdateBackupConfigRequest>({
        query: ({ backupConfigId, changes }) => ({
          url: `/backups/${backupConfigId}`,
          method: 'PATCH',
          body: changes,
        }),
        transformResponse: toBackupConfigView,
        invalidatesTags: ['Backups.Config', 'Backups.Status'],
      }),

      deleteBackupConfig: builder.mutation<void, string>({
        query: (backupConfigId) => ({
          url: `/backups/${backupConfigId}`,
          method: 'DELETE',
        }),
        invalidatesTags: ['Backups.Config', 'Backups.Status', 'Backups.Snapshots'],
      }),

      /* Puts the server back to never having had a backup. The Media Server releases the stored
         data with the backup service before deleting anything locally, so a refusal here means
         nothing was removed and the same call can simply be made again. */
      resetBackupConfig: builder.mutation<BackupResetResult, string>({
        query: (backupConfigId) => ({
          url: `/backups/${backupConfigId}/reset`,
          method: 'POST',
        }),
        /* Only the config list. The status and snapshot queries belong to the backup that was just
           deleted — invalidating them refires them against an id that now 404s; they end with the
           drawer instead. */
        invalidatesTags: ['Backups.Config'],
      }),

      getBackupSnapshots: builder.query<SnapshotPage, string>({
        query: (backupConfigId) => queryParams(`/backups/${backupConfigId}/snapshots`),
        providesTags: ['Backups.Snapshots'],
      }),

      getBackupStatus: builder.query<BackupStatusView, string>({
        query: (backupConfigId) => queryParams(`/backups/${backupConfigId}/status`),
        transformResponse: toBackupStatusView,
        providesTags: ['Backups.Status'],
      }),

      /* Queuing a run only moves the status. The snapshot list moves when the run commits, minutes
         or hours later, which no invalidation here can wait for — refetching it is the caller's
         job, off the run's completion. */
      backUpNow: builder.mutation<{ jobId: string }, string>({
        query: (backupConfigId) => ({
          url: `/backups/${backupConfigId}/run`,
          method: 'POST',
        }),
        invalidatesTags: ['Backups.Status'],
      }),

      // Progress arrives on the jobs slice's SSE stream, keyed by the job this answers with
      startRestore: builder.mutation<{ jobId: string }, { backupConfigId: string, snapshotId: string, passphrase?: string }>({
        query: ({ backupConfigId, ...body }) => ({
          url: `/backups/${backupConfigId}/restore`,
          method: 'POST',
          body,
        }),
        invalidatesTags: ['Backups.Status'],
      }),
    }),
  })

export const {
  useGetBackupConfigQuery,
  useCreateBackupConfigMutation,
  useUpdateBackupConfigMutation,
  useDeleteBackupConfigMutation,
  useResetBackupConfigMutation,
  useGetBackupSnapshotsQuery,
  useGetBackupStatusQuery,
  useBackUpNowMutation,
  useStartRestoreMutation,
} = cloudBackupsApi
