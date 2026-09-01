import { useEffect, useState } from 'react'
import { useSelector } from 'react-redux'

import Card from '@cardinalapps/ui/src/components/layout/Card'
import Drawer from '@cardinalapps/ui/src/components/layout/Drawer'
import Modal from '@cardinalapps/ui/src/components/layout/Modal'
import H3 from '@cardinalapps/ui/src/components/typography/H3'
import FormField from '@cardinalapps/ui/src/components/forms/FormField'
import NumberInput from '@cardinalapps/ui/src/components/forms/NumberInput'
import ToggleSwitch from '@cardinalapps/ui/src/components/forms/ToggleSwitch'
import Alert from '@cardinalapps/ui/src/components/interaction/Alert'
import Button from '@cardinalapps/ui/src/components/interaction/Button'
import Confirm from '@cardinalapps/ui/src/components/interaction/Confirm'
import List from '@cardinalapps/ui/src/components/interaction/List'
import type { ListItem } from '@cardinalapps/ui/src/components/interaction/List/List'

import { settingsSelectors } from '@cardinalapps/ui/src/store/slices/settings'
import set from '@cardinalapps/ui/src/store/slices/settings/thunks/set'
import { useAppDispatch } from '@cardinalapps/ui/src/hooks/useAppDispatch'
import useHasCapability from '@cardinalapps/ui/src/hooks/useHasCapability'
import { CardinalApp } from '@cardinalapps/ui/src/lib/env/cardinal'
import { formatDate } from '@cardinalapps/ui/src/lib/formatting/time'
import { formatWithCommas } from '@cardinalapps/ui/src/lib/formatting/number'
import { ACCOUNT_APP_HOST } from '@cardinalapps/ui/env'

import {
  parseBackupsError,
  useBackUpNowMutation,
  useGetBackupConfigQuery,
  useGetBackupSnapshotsQuery,
  useGetBackupStatusQuery,
  useResetBackupConfigMutation,
  useUpdateBackupConfigMutation,
} from '@cardinalapps/ui/src/store/apis/cloudBackups'
import type {
  BackupResetResult,
  SnapshotView,
} from '@cardinalapps/ui/src/store/apis/cloudBackups'

import { ENABLE_CLOUD_BACKUPS_SLUG } from '@cardinalapps/app-settings/src/admin/enable_cloud_backups'
import { ENABLE_CLOUD_BACKUPS_MUSIC_SLUG } from '@cardinalapps/app-settings/src/admin/enable_cloud_backups_music'
import { ENABLE_CLOUD_BACKUPS_PHOTOS_SLUG } from '@cardinalapps/app-settings/src/admin/enable_cloud_backups_photos'
import { ENABLE_BACKUP_UPLOAD_LIMIT_SLUG } from '@cardinalapps/app-settings/src/admin/enable_backup_upload_limit'
import {
  BACKUP_UPLOAD_LIMIT_DEFAULT,
  BACKUP_UPLOAD_LIMIT_MAX,
  BACKUP_UPLOAD_LIMIT_MB_PER_SECOND_SLUG,
  BACKUP_UPLOAD_LIMIT_MIN,
} from '@cardinalapps/app-settings/src/admin/backup_upload_limit_mb_per_second'

import { PORTAL_BACKUPS_PATH } from './RestoreSecureBackupsDrawer'
import { formatBytes } from './backupSchedule'

import i18n from './i18n.json'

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

/* What a saved backup is doing right now, the actions that change it, and the sections it covers.
   The card carries the summary. */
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

  /* Its own instance so that a section switch mid-flight cannot read as the schedule changing, and
     the button that is waiting is the only one that says so. */
  const [setBackupEnabled, { isLoading: switchingSchedule }] = useUpdateBackupConfigMutation()
  const [backUpNow, { isLoading: queueing }] = useBackUpNowMutation()
  const [resetBackup, { isLoading: resetting }] = useResetBackupConfigMutation()

  const uploadLimited = settings[ENABLE_BACKUP_UPLOAD_LIMIT_SLUG] === true
  const storedLimit = Number(settings[BACKUP_UPLOAD_LIMIT_MB_PER_SECOND_SLUG])
  const uploadLimit = Number.isFinite(storedLimit) && storedLimit > 0 ? storedLimit : BACKUP_UPLOAD_LIMIT_DEFAULT

  /* The field is typed into, so it cannot be driven by the saved value while it is being edited —
     an admin clearing it to type "12" would otherwise have the old value put straight back. */
  const [limitDraft, setLimitDraft] = useState(String(uploadLimit))

  useEffect(() => {
    setLimitDraft(String(uploadLimit))
  }, [uploadLimit])

  const [confirmingReset, setConfirmingReset] = useState(false)
  const [resetResult, setResetResult] = useState<BackupResetResult | null>(null)
  const [resetError, setResetError] = useState<string | null>(null)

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

  const setUploadLimitEnabled = (value: boolean) => dispatch(set({
    settings: { [ENABLE_BACKUP_UPLOAD_LIMIT_SLUG]: value },
    app: CardinalApp.ADMIN,
  }))

  /* Saved when the field is left rather than on every keystroke: a run reads the limit once when it
     starts, and half-typed numbers are not rates anybody meant. */
  const commitUploadLimit = () => {
    const wanted = Math.round(Number(limitDraft.trim()))

    if (!limitDraft.trim() || !Number.isFinite(wanted) || wanted < BACKUP_UPLOAD_LIMIT_MIN || wanted > BACKUP_UPLOAD_LIMIT_MAX) {
      setLimitDraft(String(uploadLimit))
      return
    }

    setLimitDraft(String(wanted))

    if (wanted !== uploadLimit) {
      dispatch(set({
        settings: { [BACKUP_UPLOAD_LIMIT_MB_PER_SECOND_SLUG]: wanted },
        app: CardinalApp.ADMIN,
      }))
    }
  }

  const sectionRow = (on: boolean): ListItem[] => [{
    id: 'section-status',
    label: i18n['cb.section.status.label'][lang],
    // Off is a settled answer, and a cached section state from before the flip must never outrank it
    value: on ? i18n['cb.enabled'][lang] : i18n['cb.disabled'][lang],
  }]

  const newest = latestSnapshot(snapshotPage?.snapshots)
  const running = !!status?.currentJob

  // The saved backup's own switch, which is what stops and starts its scheduled runs
  const scheduled = config?.enabled !== false

  /* Only the cadence stops. Nothing already in the cloud is touched, the backup keeps its
     registration, and a run asked for by hand still works while it is off. */
  const setSchedule = (on: boolean) => {
    if (config) {
      setBackupEnabled({ backupConfigId: config.backupConfigId, changes: { enabled: on } })
    }
  }

  /* Nothing has ever been committed to the cloud, so a reset has no stored data to schedule the
     removal of. The Media Server confirms it with the backup service either way; this only decides
     which of the two warnings the dialogue opens with. */
  const neverStored = !status?.lastSnapshotAt

  const encrypted = !!config?.encrypted

  const handleReset = async () => {
    if (!config) {
      return
    }

    setResetError(null)

    const result = await resetBackup(config.backupConfigId)

    setConfirmingReset(false)

    if ('error' in result) {
      const { code } = parseBackupsError(result.error)

      /* Reset has its own wording for a refusal because the shared messages are written for setting
         a backup up, and the one thing this failure has to say is that nothing was deleted. */
      setResetError(
        i18n[`cb.reset.error.${code}`]?.[lang]
          ?? i18n[`cb.error.${code}`]?.[lang]
          ?? i18n['cb.reset.error.unknown'][lang],
      )
      return
    }

    /* A scheduled purge names a date the admin has to see before this drawer goes away; an
       immediate one has nothing left to report. */
    if (result.data.outcome === 'scheduled' && result.data.deleteAt) {
      setResetResult(result.data)
      return
    }

    onClose()
  }

  const resetWarning = (
    <div
      className="reset-warning"
      data-testid="secure-backups-reset-warning"
      data-branch={neverStored ? 'immediate' : 'scheduled'}
      data-encrypted={String(encrypted)}
    >
      <p data-testid="secure-backups-reset-local">{i18n['cb.reset.confirm.local'][lang]}</p>

      {neverStored
        ? <p data-testid="secure-backups-reset-immediate">{i18n['cb.reset.confirm.immediate'][lang]}</p>
        : <p data-testid="secure-backups-reset-grace">{i18n['cb.reset.confirm.scheduled'][lang]}</p>}

      {/* Only the data waiting out the grace period can still be restored, and only its own key
          opens it — a backup with nothing stored has nothing left to need the kit for */}
      {!neverStored && encrypted && (
        <p data-testid="secure-backups-reset-kit">{i18n['cb.reset.confirm.encrypted'][lang]}</p>
      )}
    </div>
  )

  const statusItems: ListItem[] = [
    {
      id: 'last-snapshot',
      label: i18n['cb.status.last-snapshot'][lang],
      value: !enabled
        ? i18n['cb.disabled'][lang]
        : status?.lastSnapshotAt ? formatDate(status.lastSnapshotAt) : i18n['cb.status.last-snapshot.never'][lang],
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
        : status?.nextRunAt ? formatDate(status.nextRunAt) : i18n['cb.status.next-run.never'][lang],
    },
    {
      id: 'backed-up',
      label: i18n['cb.status.backed-up'][lang],
      value: newest ? formatBytes(newest.totalLogicalBytes) : i18n['cb.status.backed-up.none'][lang],
    },
    {
      id: 'file-count',
      label: i18n['cb.status.file-count'][lang],
      value: newest ? formatWithCommas(newest.fileCount) : i18n['cb.status.file-count.none'][lang],
    },
  ]

  return (
    <Drawer
      className="backup-status-drawer"
      title={i18n['cb.status.drawer.title'][lang]}
      onClose={onClose}
    >
      {!!config && (
        <Drawer.Section title={i18n['cb.status.title'][lang]}>
          {/* Inside the card, under the rows they act on, so they read as part of the status rather
              than as the section's own footer */}
          <Card padding="thin">
            {/* The card's own button answers to `secure-backups-configure` */}
            <List data-testid="secure-backups-status-details" layout="compact" items={statusItems} />

            <Drawer.Subsection>
              {/* The scheduler skips a config that already has a run queued, so the button says so
                  rather than racing it */}
              <Button
                type="button"
                data-testid="secure-backups-back-up-now"
                disabled={!canUpdate || running || queueing}
                onClick={() => backUpNow(config.backupConfigId)}
              >
                {i18n['cb.back-up-now'][lang]}
              </Button>

              {/* Two testids rather than one that changes meaning: which of them is in the drawer is
                  the whole state of the schedule */}
              <Button
                type="button"
                data-testid={scheduled ? 'secure-backups-disable-schedule' : 'secure-backups-resume-schedule'}
                disabled={!canUpdate || switchingSchedule}
                onClick={() => setSchedule(!scheduled)}
              >
                {scheduled ? i18n['cb.disable-schedule'][lang] : i18n['cb.resume-schedule'][lang]}
              </Button>

              {/* A run in flight is reading the configuration this would delete out from under it */}
              <Button
                type="button"
                data-testid="secure-backups-reset"
                color="danger"
                disabled={!canUpdate || running || resetting}
                onClick={() => setConfirmingReset(true)}
              >
                {i18n['cb.reset'][lang]}
              </Button>
            </Drawer.Subsection>

            {!!resetError && (
              <div className="reset-error" data-testid="secure-backups-reset-error">
                <Alert type="error" message={resetError} />
              </div>
            )}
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

      {/* Applies to uploads only, and to a whole run rather than to each of the transfers it makes
          at once. Restores are never held back. */}
      <Drawer.Section>
        <div className="drawer-section-heading">
          <p className="drawer-section-title">{i18n['cb.upload-limit.title'][lang]}</p>
          <ToggleSwitch
            name="enable-backup-upload-limit"
            showActiveLabel
            labelAlign="left"
            value={uploadLimited}
            disabled={!canUpdate}
            onChange={setUploadLimitEnabled}
          />
        </div>

        <Card padding="thin">
          <p className="field-note">{i18n['cb.upload-limit.desc'][lang]}</p>

          <FormField
            label={i18n['cb.upload-limit.field.label'][lang]}
            labelFor="secure-backups-upload-limit"
          >
            {/* Deliberately not asked for its value as a number: an emptied field would come back
                as 0 and the next keystroke would be typed onto it */}
            <NumberInput
              name={BACKUP_UPLOAD_LIMIT_MB_PER_SECOND_SLUG}
              id="secure-backups-upload-limit"
              size="m"
              min={BACKUP_UPLOAD_LIMIT_MIN}
              max={BACKUP_UPLOAD_LIMIT_MAX}
              value={limitDraft}
              disabled={!uploadLimited || !canUpdate}
              onChange={(value) => setLimitDraft(String(value))}
              onBlur={commitUploadLimit}
              onEnter={commitUploadLimit}
            />
          </FormField>
        </Card>
      </Drawer.Section>

      {/* Typing the backup's name is the gate: the setup is deleted the moment this is confirmed,
          and nothing here can put it back. */}
      {confirmingReset && !!config && (
        <Confirm
          title={i18n['cb.reset.confirm.title'][lang]}
          message={resetWarning}
          mustEnterText={config.name}
          loading={resetting}
          confirmButtonIsDangerous={true}
          onClose={(confirmed) => {
            if (confirmed) {
              handleReset()
            } else {
              setConfirmingReset(false)
            }
          }}
        />
      )}

      {/* The date the cloud gave back, which is the one thing the admin cannot look up again from
          here once this drawer is gone */}
      {!!resetResult?.deleteAt && (
        <Modal
          header={<H3>{i18n['cb.reset.done.title'][lang]}</H3>}
          onClose={onClose}
          footer={
            <Button type="button" data-testid="secure-backups-reset-done" onClick={onClose}>
              {i18n['cb.reset.done.close'][lang]}
            </Button>
          }
        >
          <div className="reset-done">
            <p data-testid="secure-backups-reset-scheduled" data-delete-at={resetResult.deleteAt}>
              {i18n['cb.reset.done.scheduled'][lang].replace('{date}', formatDate(resetResult.deleteAt))}
            </p>

            <Button
              href={`${ACCOUNT_APP_HOST}${PORTAL_BACKUPS_PATH}`}
              target="_blank"
              data-testid="secure-backups-reset-portal"
              arrowText={true}
            >
              {i18n['cb.reset.done.portal'][lang]}
            </Button>
          </div>
        </Modal>
      )}
    </Drawer>
  )
}

export default BackupStatusDrawer
