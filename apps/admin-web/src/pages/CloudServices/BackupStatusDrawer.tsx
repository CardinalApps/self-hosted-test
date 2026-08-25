import { useSelector } from 'react-redux'

import Card from '@cardinalapps/ui/src/components/layout/Card'
import Drawer from '@cardinalapps/ui/src/components/layout/Drawer'
import ToggleSwitch from '@cardinalapps/ui/src/components/forms/ToggleSwitch'
import Button from '@cardinalapps/ui/src/components/interaction/Button'
import List from '@cardinalapps/ui/src/components/interaction/List'
import type { ListItem } from '@cardinalapps/ui/src/components/interaction/List/List'

import { settingsSelectors } from '@cardinalapps/ui/src/store/slices/settings'
import set from '@cardinalapps/ui/src/store/slices/settings/thunks/set'
import { useAppDispatch } from '@cardinalapps/ui/src/hooks/useAppDispatch'
import useHasCapability from '@cardinalapps/ui/src/hooks/useHasCapability'
import { CardinalApp } from '@cardinalapps/ui/src/lib/env/cardinal'
import { formatDate } from '@cardinalapps/ui/src/lib/formatting/time'
import { formatWithCommas } from '@cardinalapps/ui/src/lib/formatting/number'

import {
  useBackUpNowMutation,
  useGetBackupConfigQuery,
  useGetBackupSnapshotsQuery,
  useGetBackupStatusQuery,
  useUpdateBackupConfigMutation,
} from '@cardinalapps/ui/src/store/apis/cloudBackups'
import type {
  BackupConfigView,
  ScheduleUnit,
  SnapshotView,
} from '@cardinalapps/ui/src/store/apis/cloudBackups'

import { ENABLE_CLOUD_BACKUPS_SLUG } from '@cardinalapps/app-settings/src/admin/enable_cloud_backups'
import { ENABLE_CLOUD_BACKUPS_MUSIC_SLUG } from '@cardinalapps/app-settings/src/admin/enable_cloud_backups_music'
import { ENABLE_CLOUD_BACKUPS_PHOTOS_SLUG } from '@cardinalapps/app-settings/src/admin/enable_cloud_backups_photos'

import { formatBytes } from './backupSchedule'

import i18n from './i18n.json'

// What a row reports when there is no settled answer to give, rather than a guess
const NO_VALUE = '-'

const STATUS_POLL_MS = 20000

function latestSnapshot(snapshots: SnapshotView[] | undefined): SnapshotView | null {
  /* The service pages its snapshots and the Media Server hands the page back untouched, so which
     end of it is newest is not this drawer's to assume. */
  return snapshots?.reduce((newest: SnapshotView | null, candidate) =>
    !newest || candidate.committedAt > newest.committedAt ? candidate : newest, null) ?? null
}

type BackupStatusDrawerProps = {
  onClose: () => void,
}

// What a saved backup is doing: the schedule it was given, the sections it covers, and live status
function BackupStatusDrawer({ onClose }: BackupStatusDrawerProps) {
  const dispatch = useAppDispatch()
  const settings = useSelector(settingsSelectors.current)
  const { lang } = settings
  const canUpdate = useHasCapability('ServerSettings.Update')

  const enabled = settings[ENABLE_CLOUD_BACKUPS_SLUG] === true
  const musicEnabled = enabled && settings[ENABLE_CLOUD_BACKUPS_MUSIC_SLUG] === true
  const photosEnabled = enabled && settings[ENABLE_CLOUD_BACKUPS_PHOTOS_SLUG] === true

  const { data: config } = useGetBackupConfigQuery()
  const configId = config?.backupConfigId ?? ''

  const { data: status } = useGetBackupStatusQuery(configId, {
    skip: !configId,
    pollingInterval: STATUS_POLL_MS,
  })
  const { data: snapshotPage } = useGetBackupSnapshotsQuery(configId, { skip: !configId })

  const [updateBackupConfig] = useUpdateBackupConfigMutation()
  const [backUpNow, { isLoading: queueing }] = useBackUpNowMutation()

  const unitLabel = (candidate: ScheduleUnit, count: number): string =>
    i18n[`cb.schedule.unit.${candidate}.${count === 1 ? 'one' : 'other'}`][lang]

  const scheduleSentence = (scheduleEvery: number, scheduleUnit: ScheduleUnit): string =>
    i18n['cb.schedule.sentence'][lang]
      .replace('{every}', String(scheduleEvery))
      .replace('{unit}', unitLabel(scheduleUnit, scheduleEvery))

  /* Written to the settings slice because that is what the switches read, and mirrored onto the
     backup itself because the backup job reads the domains from there, not from settings. */
  const setSection = async (slug: string, changeKey: 'sectionMusic' | 'sectionPhotos', value: boolean) => {
    await dispatch(set({
      settings: { [slug]: value },
      app: CardinalApp.ADMIN,
    }))

    if (config) {
      await updateBackupConfig({
        backupConfigId: config.backupConfigId,
        changes: { [changeKey]: value },
      })
    }
  }

  const summaryItems = (saved: BackupConfigView): ListItem[] => {
    const sentence = scheduleSentence(saved.scheduleEvery, saved.scheduleUnit)

    return [
      { id: 'name', label: i18n['cb.summary.name'][lang], value: saved.name },
      {
        id: 'schedule',
        label: i18n['cb.summary.schedule'][lang],
        value: saved.scheduleTimeOfDay
          ? i18n['cb.summary.schedule-at'][lang]
            .replace('{sentence}', sentence)
            .replace('{time}', saved.scheduleTimeOfDay)
          : sentence,
      },
      { id: 'target', label: i18n['cb.summary.target'][lang], value: i18n['cb.target.cardinal'][lang] },
      {
        id: 'storage-class',
        label: i18n['cb.summary.storage-class'][lang],
        value: i18n[`cb.summary.class.${saved.storageClass}`][lang],
      },
      {
        id: 'encryption',
        label: i18n['cb.summary.encryption'][lang],
        value: saved.encrypted ? i18n['cb.value.on'][lang] : i18n['cb.value.off'][lang],
      },
    ]
  }

  const sectionRow = (on: boolean): ListItem[] => [{
    id: 'section-status',
    label: i18n['cb.section.status.label'][lang],
    // Off is a settled answer, and a cached section state from before the flip must never outrank it
    value: on ? i18n['cb.enabled'][lang] : i18n['cb.disabled'][lang],
  }]

  const newest = latestSnapshot(snapshotPage?.snapshots)
  const running = !!status?.currentJob

  const statusItems: ListItem[] = [
    {
      id: 'last-snapshot',
      label: i18n['cb.status.last-snapshot'][lang],
      value: !enabled
        ? i18n['cb.disabled'][lang]
        : status?.lastSnapshotAt ? formatDate(status.lastSnapshotAt) : NO_VALUE,
    },
    ...(enabled && running ? [{
      id: 'in-progress',
      label: i18n['cb.status.in-progress'][lang],
      value: i18n['cb.status.progress'][lang]
        .replace('{done}', formatWithCommas(status?.currentJob?.completedTasks ?? 0))
        .replace('{total}', formatWithCommas(status?.currentJob?.totalTasks ?? 0)),
    }] : []),
    {
      id: 'next-run',
      label: i18n['cb.status.next-run'][lang],
      value: !enabled
        ? i18n['cb.disabled'][lang]
        : status?.nextRunAt ? formatDate(status.nextRunAt) : NO_VALUE,
    },
    {
      id: 'backed-up',
      label: i18n['cb.status.backed-up'][lang],
      value: newest ? formatBytes(newest.totalLogicalBytes) : NO_VALUE,
    },
    {
      id: 'file-count',
      label: i18n['cb.status.file-count'][lang],
      value: newest ? formatWithCommas(newest.fileCount) : NO_VALUE,
    },
  ]

  return (
    <Drawer
      className="backup-status-drawer"
      title={i18n['cb.status.drawer.title'][lang]}
      onClose={onClose}
    >
      {!!config && (
        <Drawer.Section title={i18n['cb.setup.title'][lang]}>
          <Card padding="thin">
            <List layout="compact" items={summaryItems(config)} />
          </Card>
        </Drawer.Section>
      )}

      <Drawer.Section>
        <div className="drawer-section-heading">
          <p className="drawer-section-title">{i18n['cb.music.title'][lang]}</p>
          <ToggleSwitch
            name="enable-cloud-backups-music"
            showActiveLabel
            labelAlign="left"
            value={musicEnabled}
            disabled={!enabled || !canUpdate}
            onChange={(value) => setSection(ENABLE_CLOUD_BACKUPS_MUSIC_SLUG, 'sectionMusic', value)}
          />
        </div>

        <Card padding="thin">
          <List data-testid="secure-backups-music-status" layout="compact" items={sectionRow(musicEnabled)} />
        </Card>
      </Drawer.Section>

      <Drawer.Section>
        <div className="drawer-section-heading">
          <p className="drawer-section-title">{i18n['cb.photos.title'][lang]}</p>
          <ToggleSwitch
            name="enable-cloud-backups-photos"
            showActiveLabel
            labelAlign="left"
            value={photosEnabled}
            disabled={!enabled || !canUpdate}
            onChange={(value) => setSection(ENABLE_CLOUD_BACKUPS_PHOTOS_SLUG, 'sectionPhotos', value)}
          />
        </div>

        <Card padding="thin">
          <List data-testid="secure-backups-photos-status" layout="compact" items={sectionRow(photosEnabled)} />
        </Card>
      </Drawer.Section>

      {!!config && (
        <Drawer.Section title={i18n['cb.status.title'][lang]}>
          <Card padding="thin">
            {/* The card's own Status button already answers to `secure-backups-status` */}
            <List data-testid="secure-backups-status-details" layout="compact" items={statusItems} />

            <footer>
              {/* The scheduler skips a config that already has a run queued, so the button says so
                  rather than racing it */}
              <Button
                data-testid="secure-backups-back-up-now"
                disabled={!enabled || !canUpdate || running || queueing}
                onClick={() => backUpNow(config.backupConfigId)}
              >
                {i18n['cb.back-up-now'][lang]}
              </Button>
            </footer>
          </Card>
        </Drawer.Section>
      )}
    </Drawer>
  )
}

export default BackupStatusDrawer
