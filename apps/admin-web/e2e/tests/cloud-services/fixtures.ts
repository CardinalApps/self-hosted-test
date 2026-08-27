import type { Page, Route } from '@playwright/test'

import { dispatchAction } from '@cardinalapps/e2e-helpers'

// The e2e harness has no Backup Server, no gateway and no granted cloud account, so everything the
// Secure Backups card and the Restore drawer read is served from here. The shapes are the Media
// Server's own: `GET /backups` answers with rows, `/status` with the summary the card polls, and
// `/snapshots` with the backup service's page passed through untouched.

export const BACKUP_CONFIG_ID = 'bc-e2e-1'

export const BACKUP_NAME = 'Nightly'

export type RawConfig = {
  backupConfigId: string,
  name: string,
  target: string,
  scheduleEvery: number,
  scheduleUnit: string,
  scheduleTimeOfDay: string | null,
  libraryIds: string[],
  sectionMusic: boolean,
  sectionPhotos: boolean,
  encrypted: boolean,
  storageClass: string,
  enabled: boolean,
  lastRunAt: string | null,
  nextRunAt: string | null,
  lastSnapshotAt: string | null,
}

export type RawJob = {
  jobId: string,
  type: string,
  status: string,
  completedTasks: number,
  totalTasks: number,
  errorMessage: string | null,
  completedAt: string | null,
}

export type RawStatus = {
  backupConfigId: string,
  enabled: boolean,
  encrypted: boolean,
  storageClass: string,
  lastRunAt: string | null,
  nextRunAt: string | null,
  lastSnapshotAt: string | null,
  rootKeyPresent: boolean,
  currentJob: RawJob | null,
  lastJob: RawJob | null,
}

export type RawSnapshot = {
  snapshotId: string,
  committedAt: string,
  totalLogicalBytes: number,
  fileCount: number,
  bytesAdded: number,
}

export function config(overrides: Partial<RawConfig> = {}): RawConfig {
  return {
    backupConfigId: BACKUP_CONFIG_ID,
    name: BACKUP_NAME,
    target: 'cardinal',
    scheduleEvery: 1,
    scheduleUnit: 'day',
    scheduleTimeOfDay: '03:00',
    libraryIds: [],
    sectionMusic: true,
    sectionPhotos: false,
    encrypted: false,
    storageClass: 'standard',
    enabled: true,
    lastRunAt: '2026-08-01T03:00:00.000Z',
    nextRunAt: '2026-08-02T03:00:00.000Z',
    lastSnapshotAt: '2026-08-01T03:12:00.000Z',
    ...overrides,
  }
}

export function status(overrides: Partial<RawStatus> = {}): RawStatus {
  return {
    backupConfigId: BACKUP_CONFIG_ID,
    enabled: true,
    encrypted: false,
    storageClass: 'standard',
    lastRunAt: '2026-08-01T03:00:00.000Z',
    nextRunAt: '2026-08-02T03:00:00.000Z',
    lastSnapshotAt: '2026-08-01T03:12:00.000Z',
    rootKeyPresent: false,
    currentJob: null,
    lastJob: null,
    ...overrides,
  }
}

export function job(overrides: Partial<RawJob> = {}): RawJob {
  return {
    jobId: 'job-restore-1',
    type: 'cloud_restore',
    status: 'running',
    completedTasks: 0,
    totalTasks: 0,
    errorMessage: null,
    completedAt: null,
    ...overrides,
  }
}

// Newest last on purpose: the drawer is the one that has to put them in order
export const SNAPSHOTS: RawSnapshot[] = [
  {
    snapshotId: 'snap-oldest',
    committedAt: '2026-07-30T03:12:00.000Z',
    totalLogicalBytes: 1024 * 1024 * 400,
    fileCount: 1200,
    bytesAdded: 1024 * 1024 * 400,
  },
  {
    snapshotId: 'snap-newest',
    committedAt: '2026-08-01T03:12:00.000Z',
    totalLogicalBytes: 1024 * 1024 * 1024 * 3,
    fileCount: 4210,
    bytesAdded: 1024 * 1024 * 90,
  },
  {
    snapshotId: 'snap-middle',
    committedAt: '2026-07-31T03:12:00.000Z',
    totalLogicalBytes: 1024 * 1024 * 900,
    fileCount: 2400,
    bytesAdded: 1024 * 1024 * 500,
  },
]

type StubOptions = {
  configs?: RawConfig[],
  status?: RawStatus,
  snapshots?: RawSnapshot[],
  // What POST /restore answers with. Defaults to an accepted restore.
  restore?: { httpStatus: number, body: unknown },
  // What POST /backups answers with. Defaults to the config it was asked to create.
  create?: { httpStatus: number, body: unknown },
  // What POST /backups/:id/reset answers with. Defaults to a scheduled purge.
  reset?: { httpStatus: number, body: unknown },
}

// The date the stubbed backup service schedules the stored data's removal for
export const RESET_DELETE_AT = '2026-09-25T00:00:00.000Z'

function json(route: Route, httpStatus: number, body: unknown): Promise<void> {
  return route.fulfill({
    status: httpStatus,
    contentType: 'application/json',
    body: JSON.stringify(body),
  })
}

/*
 * Turns the Secure Backups setting on without discarding the rest of the server's settings — the
 * card gates every one of its queries on it, and the theme and language rows travel in the same
 * response.
 */
export async function enableCloudBackups(
  page: Page,
  // Any other slug this spec needs pinned, such as a section that has to start off
  overrides: Record<string, unknown> = {},
): Promise<void> {
  await page.route('**/api/v1/settings/admin', async (route) => {
    const response = await route.fetch()
    const body = await response.json() as { settings?: Record<string, unknown> }

    await json(route, 200, {
      ...body,
      settings: { ...body.settings, enable_cloud_backups: true, ...overrides },
    })
  })
}

/*
 * Pins the session to signed-out of Cardinal Cloud. Worth doing explicitly: an auth server that
 * answers with a 5xx — or is not running at all — leaves a cached session standing rather than
 * signing it out, so "no cloud login" is not what an untouched harness necessarily produces.
 */
export async function signOutOfCloud(page: Page): Promise<void> {
  await page.route('**/user', (route) => json(route, 401, { message: 'Unauthorized' }))
  await page.route('**/user/pii', (route) => json(route, 401, { message: 'Unauthorized' }))
}

export async function stubBackups(page: Page, options: StubOptions = {}): Promise<void> {
  const configs = options.configs ?? [config()]
  const currentStatus = options.status ?? status()
  const snapshots = options.snapshots ?? SNAPSHOTS
  const restore = options.restore ?? { httpStatus: 201, body: job() }
  const create = options.create ?? { httpStatus: 201, body: config() }
  const reset = options.reset ?? {
    httpStatus: 201,
    body: { outcome: 'scheduled', deleteAt: RESET_DELETE_AT },
  }

  // One path, two verbs: the list the card reads and the set-up the drawer posts
  await page.route('**/api/v1/backups', (route) => route.request().method() === 'POST'
    ? json(route, create.httpStatus, create.body)
    : json(route, 200, configs))

  await page.route('**/api/v1/backups/*/status', (route) => json(route, 200, currentStatus))

  await page.route('**/api/v1/backups/*/snapshots', (route) => json(route, 200, {
    snapshots,
    total: snapshots.length,
    limit: 50,
    offset: 0,
  }))

  await page.route('**/api/v1/backups/*/restore', (route) => json(route, restore.httpStatus, restore.body))

  await page.route('**/api/v1/backups/*/reset', (route) => json(route, reset.httpStatus, reset.body))
}

/*
 * A reset that actually takes: the POST answers as armed, and from then on the server has no backup
 * at all — which is what puts the card back to offering the creation flow. Registered after
 * `stubBackups` so its list route is the one Playwright reaches first. Resolves with the array the
 * reset requests land in.
 */
export async function trackReset(
  page: Page,
  answer: { httpStatus: number, body: unknown } = {
    httpStatus: 201,
    body: { outcome: 'scheduled', deleteAt: RESET_DELETE_AT },
  },
): Promise<string[]> {
  const resets: string[] = []
  let configs = [config()]

  await page.route('**/api/v1/backups/*/reset', async (route) => {
    resets.push(route.request().url())

    // Only a reset the server accepted leaves it with nothing configured
    if (answer.httpStatus < 400) {
      configs = []
    }

    await json(route, answer.httpStatus, answer.body)
  })

  await page.route('**/api/v1/backups', async (route) => {
    if (route.request().method() !== 'GET') {
      await route.fallback()
      return
    }

    await json(route, 200, configs)
  })

  return resets
}

/*
 * Setting a backup up mints its credential with the admin's cloud account, so the card only offers
 * that button once the cloud IDP has answered for the session. A guest session never asks the cloud
 * anything — no request goes out to intercept — so the store is told directly.
 */
export async function pretendCloudLoggedIn(page: Page): Promise<void> {
  await dispatchAction(page, { type: 'cloudUser/setLoggedIn', payload: true })

  /* Setting one up also needs a subscribed account, and the harness has no Cardinal Cloud to get a
     real one from — an unsubscribed session is offered the login notice instead of the button. */
  await dispatchAction(page, { type: 'cloudUser/setUserData', payload: { subscription: 'pro' } })
}

/*
 * The creation drawer, which the card only offers while no backup exists — a configured card shows
 * Configure and Restore in its footer instead.
 */
export async function openCreateScheduleForm(page: Page): Promise<void> {
  await pretendCloudLoggedIn(page)
  await page.click('[data-testid="secure-backups-setup"]')
  await page.waitForSelector('.configure-secure-backups-drawer', { timeout: 10_000 })
  await page.waitForSelector('.secure-backups-setup-form', { timeout: 10_000 })
}

/*
 * The other half of the split: what a saved backup is doing, the actions that change it, and the
 * sections it covers. The card's Configure button is the only way in.
 */
export async function openStatusDrawer(page: Page): Promise<void> {
  await page.click('[data-testid="secure-backups-configure"]')
  await page.waitForSelector('.backup-status-drawer', { timeout: 10_000 })
}

/*
 * Answers the settings write a section switch makes, so a toggle in a spec cannot reach the
 * developer's own media server. Resolves with the array the writes land in, newest last.
 */
export async function captureSettingsWrites(page: Page): Promise<Record<string, unknown>[]> {
  const writes: Record<string, unknown>[] = []

  await page.route('**/api/v1/settings', async (route) => {
    if (route.request().method() !== 'PATCH') {
      await route.fallback()
      return
    }

    const body = route.request().postDataJSON() as { settings?: Record<string, unknown> }

    writes.push(body?.settings ?? {})

    await json(route, 200, { settings: body?.settings ?? {} })
  })

  return writes
}

/*
 * The same for the backup the switch mirrors itself onto. Registered after `stubBackups` on
 * purpose: Playwright checks handlers newest first, and everything that is not a PATCH of the
 * config itself falls through to the routes that drawer already relies on.
 */
export async function captureConfigPatches(page: Page): Promise<Record<string, unknown>[]> {
  const patches: Record<string, unknown>[] = []

  await page.route('**/api/v1/backups/*', async (route) => {
    if (route.request().method() !== 'PATCH') {
      await route.fallback()
      return
    }

    const changes = route.request().postDataJSON() as Record<string, unknown>

    patches.push(changes ?? {})

    await json(route, 200, { ...config(), ...changes })
  })

  return patches
}

/*
 * The same again for a spec that changes the backup and then reads the change back off the card.
 * `captureConfigPatches` answers the PATCH but leaves `GET /backups` on whatever it started as, so
 * the card would paint the old state the moment the mutation invalidates its query. This one
 * remembers instead: registered after `stubBackups`, its list route is the one Playwright reaches
 * first, and everything that is not the config itself falls through to the routes already there.
 */
export async function trackConfigChanges(
  page: Page,
  initial: RawConfig = config(),
): Promise<Record<string, unknown>[]> {
  const patches: Record<string, unknown>[] = []
  let current = initial

  await page.route('**/api/v1/backups/*', async (route) => {
    if (route.request().method() !== 'PATCH') {
      await route.fallback()
      return
    }

    const changes = route.request().postDataJSON() as Record<string, unknown>

    patches.push(changes ?? {})
    current = { ...current, ...changes }

    await json(route, 200, current)
  })

  await page.route('**/api/v1/backups', async (route) => {
    if (route.request().method() !== 'GET') {
      await route.fallback()
      return
    }

    await json(route, 200, [current])
  })

  return patches
}

// Toggle inputs sit off-viewport behind their switch, so the label is what a person clicks
export function toggleSwitch(page: Page, name: string) {
  return page.locator(`.toggle-switch-box:has(input[name="${name}"]) label.toggle-switch`)
}

// The card's footer is the only way into the Restore drawer
export async function openRestoreDrawer(page: Page): Promise<void> {
  await page.click('[data-testid="secure-backups-restore"]')
  await page.waitForSelector('.restore-secure-backups-drawer', { timeout: 10_000 })
}

export async function gotoCloudServices(page: Page): Promise<void> {
  await page.click('a[href="/admin/cloud-services"]')
  await page.waitForURL((url) => url.pathname === '/admin/cloud-services', { timeout: 10_000 })
}
