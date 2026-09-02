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

/* The harness has no Cardinal Cloud, so the Uptime card's every source is served from here too:
   the setting its switch reads, the status it paints its rows from, and the two endpoints that
   turn the service on and off. The shapes are the Media Server's own. */

export type RawUptimeError = {
  at: string,
  message: string,
}

export type RawUptimeStatus = {
  enabled: boolean,
  credential: boolean,
  awaitingAccess: boolean,
  lastAcknowledgedAt: string | null,
  lastError: RawUptimeError | null,
  nextPingAt: string | null,
  pingIntervalSeconds: number,
  gracePeriodSeconds: number,
  recoveryEmail: boolean,
  tokenExpiresAt: string | null,
}

export const UPTIME_ACKNOWLEDGED_AT = '2026-08-01T03:04:00.000Z'

export const UPTIME_FAILED_AT = '2026-08-01T03:06:00.000Z'

// What the stubbed cloud acknowledges a check-in asked for by hand at, later than any of the above
export const UPTIME_CHECKED_IN_AT = '2026-08-01T04:10:00.000Z'

export function uptimeStatus(overrides: Partial<RawUptimeStatus> = {}): RawUptimeStatus {
  return {
    enabled: true,
    credential: true,
    awaitingAccess: false,
    lastAcknowledgedAt: UPTIME_ACKNOWLEDGED_AT,
    lastError: null,
    nextPingAt: '2026-08-01T03:05:00.000Z',
    pingIntervalSeconds: 60,
    gracePeriodSeconds: 300,
    recoveryEmail: true,
    tokenExpiresAt: '2027-08-01T03:00:00.000Z',
    ...overrides,
  }
}

export type RawServiceAccessFeature = {
  slug: string,
  name: string,
  mode: string,
  status: string,
  requestedAt: string | null,
  decidedAt: string | null,
}

/* One grant as the cloud IDP reports it. Pending is the queue entry a refused enable leaves behind;
   an open feature is granted to every account whatever its own grant says. */
export function uptimeFeature(status = 'pending', mode = 'gated'): RawServiceAccessFeature {
  return {
    slug: 'uptime',
    name: 'Uptime',
    mode,
    status,
    requestedAt: '2026-08-01T03:00:00.000Z',
    decidedAt: null,
  }
}

/* The words the stubbed cloud refuses a mint with. A spec asserts they are nowhere on the card:
   the queue note is the app's own, not whatever the server said on the way past. */
export const UPTIME_REFUSAL_MESSAGE = 'Stubbed cloud refusal for the Uptime mint.'

type UptimeStubOptions = {
  // Whether Uptime starts switched on. Drives both the setting and the stubbed status.
  enabled?: boolean,
  status?: Partial<RawUptimeStatus>,
  // Any other slug this spec needs pinned alongside `enable_uptime`
  settings?: Record<string, unknown>,
  // What POST /uptime/enable answers with. Defaults to the service switched on.
  enable?: { httpStatus: number, body?: unknown },
  // What POST /uptime/disable answers with. Defaults to a clean switch-off.
  disable?: { httpStatus: number, body?: unknown },
  // What POST /uptime/check-in answers with. Defaults to an acknowledged check-in.
  checkIn?: { httpStatus: number, body?: unknown },
  // What the cloud IDP reports about this account's grants
  features?: RawServiceAccessFeature[],
}

export type UptimeCalls = {
  enables: string[],
  disables: string[],
  // The check-ins the card asked for by hand, newest last
  checkIns: string[],
  // The feature slugs the card asked the cloud IDP to withdraw, newest last
  retractions: string[][],
  /* The settings the drawer wrote, newest last. Recorded here rather than by
     `captureSettingsWrites` because the drawer's selects are driven by the settings the app syncs
     back: a stub that answered the PATCH but kept serving the old values would bounce a select to
     its previous choice and have it write a second time. */
  settings: Record<string, unknown>[],
}

/*
 * Registers every Uptime route and resolves with the calls the card made. The switch is server
 * state rather than a client setting — the Media Server flips `enable_uptime` itself once the
 * credential is minted — so the stub remembers the flip and the settings route answers with it.
 */
export async function stubUptime(page: Page, options: UptimeStubOptions = {}): Promise<UptimeCalls> {
  const calls: UptimeCalls = { enables: [], disables: [], checkIns: [], retractions: [], settings: [] }
  const enable = options.enable ?? { httpStatus: 201 }
  const disable = options.disable ?? { httpStatus: 201 }
  const checkIn = options.checkIn ?? { httpStatus: 200 }

  let enabled = options.enabled ?? false
  let features = options.features ?? []

  /* On with no credential: the server has the owner's ask and cannot check in with it. A mint that
     lands is the only thing that ends it, which is what the enable route below does. */
  let awaiting = options.status?.awaitingAccess === true

  // Set once a check-in asked for by hand has been acknowledged, so the status the card re-reads moves
  let checkedInAt: string | null = null

  // Everything this stub has been asked to hold, including whatever the drawer has since written
  const stored: Record<string, unknown> = { ...options.settings }

  const current = (): RawUptimeStatus => uptimeStatus({
    enabled,
    ...options.status,
    credential: !awaiting,
    awaitingAccess: awaiting,
    ...(checkedInAt ? { lastAcknowledgedAt: checkedInAt, lastError: null } : {}),
  })

  await page.route('**/api/v1/settings/admin', async (route) => {
    /* Turning the service on and off re-reads the settings, so one of these is usually still in
       flight when a spec ends — and a request whose page has gone has nobody left to answer. */
    try {
      const response = await route.fetch()
      const body = await response.json() as { settings?: Record<string, unknown> }

      await json(route, 200, {
        ...body,
        settings: { ...body.settings, enable_uptime: enabled, ...stored },
      })
    } catch {
      // The page is gone; there is nothing left to serve it to
    }
  })

  // So that a switch in the drawer cannot reach the developer's own media server
  await page.route('**/api/v1/settings', async (route) => {
    if (route.request().method() !== 'PATCH') {
      await route.fallback()
      return
    }

    const body = route.request().postDataJSON() as { settings?: Record<string, unknown> }
    const written = body?.settings ?? {}

    calls.settings.push(written)
    Object.assign(stored, written)

    await json(route, 200, { settings: written })
  })

  await page.route('**/api/v1/uptime/status', (route) => json(route, 200, current()))

  await page.route('**/api/v1/uptime/enable', async (route) => {
    calls.enables.push(route.request().url())

    /* An accepted mint switches the service on, and so does a refusal for want of access: the
       Media Server records the owner having asked, which is the queue entry the card reads. */
    const queued = (enable.body as { code?: string } | undefined)?.code === 'service_access_required'

    if (enable.httpStatus < 400 || queued) {
      enabled = true
      awaiting = queued

      // The Media Server checks in as soon as it holds the credential, so the status it answers
      // with already carries the acknowledgement
      if (!queued) {
        checkedInAt = UPTIME_CHECKED_IN_AT
      }
    }

    await json(route, enable.httpStatus, enable.body ?? current())
  })

  await page.route('**/api/v1/uptime/disable', async (route) => {
    calls.disables.push(route.request().url())

    // Switching off ends a wait as well as a running service, credential and all
    if (disable.httpStatus < 400) {
      enabled = false
      awaiting = false
    }

    await json(route, disable.httpStatus, disable.body ?? { ...current(), warnings: [] })
  })

  /* One check-in on the spot, answered the way the Media Server does: with the status the check-in
     left behind, whose acknowledgement has moved. */
  await page.route('**/api/v1/uptime/check-in', async (route) => {
    calls.checkIns.push(route.request().url())

    if (checkIn.httpStatus < 400) {
      checkedInAt = UPTIME_CHECKED_IN_AT
    }

    await json(route, checkIn.httpStatus, checkIn.body ?? current())
  })

  /* The card reads the account's grants straight from the cloud IDP rather than through the Media
     Server, so an unstubbed spec would reach whatever auth server the dev build points at. */
  await page.route('**/user/service-access', (route) => json(route, 200, { features }))

  /* Withdrawing a queue entry, as the card does on the way out. Registered after the grants route
     and modelled rather than merely recorded: the real auth server drops the request, so a card
     that re-read the old grants would paint the wait it just withdrew. */
  await page.route('**/user/service-access/retractions', async (route) => {
    const body = route.request().postDataJSON() as { features?: string[] }
    const slugs = body?.features ?? []

    calls.retractions.push(slugs)
    features = features.filter((feature) => !slugs.includes(feature.slug))

    await json(route, 200, { retracted: slugs })
  })

  return calls
}

// The Uptime card's footer is the only way into its drawer
export async function openUptimeDrawer(page: Page): Promise<void> {
  await page.click('[data-testid="uptime-configure"]')
  await page.waitForSelector('.configure-uptime-drawer', { timeout: 10_000 })
}

/*
 * Picks a value out of one of the drawer's selects. The options are buttons carrying their own
 * value, so nothing here reads a label.
 */
export async function chooseSelectValue(page: Page, name: string, value: string): Promise<void> {
  const select = page.locator(`.custom-select[data-name="${name}"]`)

  await select.locator('.typing-area .upper').click()
  await select.locator(`button.option[value="${value}"]`).click()
}
