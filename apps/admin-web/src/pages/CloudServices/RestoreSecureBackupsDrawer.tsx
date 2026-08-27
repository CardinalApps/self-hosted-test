import { useState } from 'react'
import { useSelector } from 'react-redux'
import { Link } from 'react-router-dom'

import Card from '@cardinalapps/ui/src/components/layout/Card'
import Drawer from '@cardinalapps/ui/src/components/layout/Drawer'
import ProgressBar from '@cardinalapps/ui/src/components/layout/ProgressBar'
import Icon from '@cardinalapps/ui/src/components/typography/Icon'
import FormField from '@cardinalapps/ui/src/components/forms/FormField'
import TextInput from '@cardinalapps/ui/src/components/forms/TextInput'
import Alert from '@cardinalapps/ui/src/components/interaction/Alert'
import Button from '@cardinalapps/ui/src/components/interaction/Button'
import Confirm from '@cardinalapps/ui/src/components/interaction/Confirm'
import List from '@cardinalapps/ui/src/components/interaction/List'
import type { ListItem } from '@cardinalapps/ui/src/components/interaction/List/List'

import { settingsSelectors } from '@cardinalapps/ui/src/store/slices/settings'
import useHasCapability from '@cardinalapps/ui/src/hooks/useHasCapability'
import { AdminRoutes } from '@cardinalapps/ui/src/lib/net/router'
import { formatDate } from '@cardinalapps/ui/src/lib/formatting/time'
import { formatWithCommas } from '@cardinalapps/ui/src/lib/formatting/number'
import { SERVICE_ACCESS_REQUIRED_CODE } from '@cardinalapps/ui/src/lib/auth/serviceAccess'
import { ACCOUNT_APP_HOST } from '@cardinalapps/ui/env'

import {
  parseBackupsError,
  useGetBackupConfigQuery,
  useGetBackupSnapshotsQuery,
  useGetBackupStatusQuery,
  useStartRestoreMutation,
} from '@cardinalapps/ui/src/store/apis/cloudBackups'
import type {
  BackupsErrorCode,
  SnapshotView,
} from '@cardinalapps/ui/src/store/apis/cloudBackups'

import { formatBytes } from './backupSchedule'

import i18n from './i18n.json'

// What a row reports when there is no settled answer to give, rather than a guess
const NO_VALUE = '-'

const STATUS_POLL_MS = 20000

const RESTORE_JOB_TYPE = 'cloud_restore'

/* Only the section within the portal is written down here; the portal's origin is topology's, and
   arrives already resolved for this environment. */
export const PORTAL_BACKUPS_PATH = '/account/backups'

/* The service pages its snapshots and the Media Server hands the page back untouched, so the order
   they arrive in is not this drawer's to trust. */
export function newestFirst(snapshots: SnapshotView[]): SnapshotView[] {
  return [...snapshots].sort((a, b) => b.committedAt.localeCompare(a.committedAt))
}

type RestoreSecureBackupsDrawerProps = {
  onClose: () => void,
}

// Picking a snapshot and putting it back, which is a job the Media Server owns once it starts
function RestoreSecureBackupsDrawer({ onClose }: RestoreSecureBackupsDrawerProps) {
  const { lang } = useSelector(settingsSelectors.current)
  const canOperate = useHasCapability('Backups.Operate')

  const { data: config } = useGetBackupConfigQuery()
  const configId = config?.backupConfigId ?? ''

  const { data: status } = useGetBackupStatusQuery(configId, {
    skip: !configId,
    pollingInterval: STATUS_POLL_MS,
  })
  const { data: snapshotPage, isUninitialized: snapshotsUninitialized } = useGetBackupSnapshotsQuery(configId, {
    skip: !configId,
  })

  const [startRestore, { isLoading: starting }] = useStartRestoreMutation()

  const [passphrase, setPassphrase] = useState('')
  const [passphraseError, setPassphraseError] = useState<string | null>(null)
  const [errorCode, setErrorCode] = useState<BackupsErrorCode | null>(null)
  const [pendingSnapshotId, setPendingSnapshotId] = useState<string | null>(null)

  /* The key that opens an encrypted backup lives in this server's options once it has been set up
     here. Restoring onto a server that never held it is the one path that has to ask. */
  const needsPassphrase = !!config?.encrypted && !!status && !status.rootKeyPresent

  const currentJob = status?.currentJob ?? null
  const restoreRunning = currentJob?.type === RESTORE_JOB_TYPE

  /* Any run at all blocks the next one — the Media Server refuses a second while one is queued or
     in progress — so a backup upload closes the restore controls just as a restore does. */
  const busy = !!currentJob || starting

  const snapshots = newestFirst(snapshotPage?.snapshots ?? [])

  const backupsError = (code: string): string =>
    i18n[`cb.restore.error.${code}`]?.[lang] ?? i18n[`cb.error.${code}`]?.[lang] ?? i18n['cb.error.unknown'][lang]

  const handleConfirm = async (snapshotId: string) => {
    if (!config) {
      return
    }

    setPassphraseError(null)
    setErrorCode(null)

    const result = await startRestore({
      backupConfigId: config.backupConfigId,
      snapshotId,
      ...(needsPassphrase && passphrase ? { passphrase } : {}),
    })

    if ('error' in result) {
      const { code } = parseBackupsError(result.error)

      // The passphrase is the one refusal with a field to report against, and it keeps its value
      if (code === 'wrong_passphrase') {
        setPassphraseError(backupsError(code))
        return
      }

      setErrorCode(code)
      return
    }

    setPassphrase('')
  }

  const snapshotItems: ListItem[] = snapshots.map((snapshot) => ({
    id: snapshot.snapshotId,
    label: (
      <span className="snapshot-label">
        <span className="snapshot-date">{formatDate(snapshot.committedAt)}</span>
        <span className="snapshot-facts">
          {i18n['cb.restore.snapshot.facts'][lang]
            .replace('{size}', formatBytes(snapshot.totalLogicalBytes))
            .replace('{files}', formatWithCommas(snapshot.fileCount))}
        </span>
      </span>
    ),
    // `List` cannot mark a row, so the row's own control carries the snapshot it belongs to
    value: canOperate
      ? (
        <Button
          type="button"
          data-testid="restore-snapshot"
          data-snapshot-id={snapshot.snapshotId}
          disabled={busy}
          onClick={() => setPendingSnapshotId(snapshot.snapshotId)}
        >
          {i18n['cb.restore.action'][lang]}
        </Button>
      )
      : undefined,
  }))

  const progressCard = (
    <Card padding="thin" className="restore-progress">
      {/* `Card` drops anything it does not declare, so the hook goes on a node of this drawer's own */}
      <div data-testid="restore-progress">
        <p className="field-note">{i18n['cb.restore.running.desc'][lang]}</p>

        <ProgressBar
          current={currentJob?.completedTasks ?? 0}
          total={currentJob?.totalTasks ?? 0}
          showCount={true}
        />

        {/* A long restore needs somewhere to live once this drawer is closed */}
        <p className="field-note">
          <Link to={AdminRoutes.jobs}>{i18n['cb.restore.running.jobs-link'][lang]}</Link>
        </p>
      </div>
    </Card>
  )

  const coverageError = (
    <div className="restore-error coverage" data-testid="restore-error-coverage">
      <Alert type="error" message={i18n['cb.restore.error.no_coverage'][lang]} />

      <Button
        href={`${ACCOUNT_APP_HOST}${PORTAL_BACKUPS_PATH}`}
        target="_blank"
        data-testid="restore-portal-link"
        arrowText={true}
      >
        {i18n['cb.restore.no-coverage.action'][lang]}
      </Button>
    </div>
  )

  const errorNode = () => {
    if (!errorCode) {
      return null
    }

    if (errorCode === 'no_coverage') {
      return coverageError
    }

    /* The cloud files the request while turning the attempt down, so an ungranted account is
       waiting rather than refused. */
    if (errorCode === SERVICE_ACCESS_REQUIRED_CODE) {
      return (
        <p className="access-note" data-testid="restore-queued">
          <Icon fa="fas fa-info-circle" hoverType={null} />
          {i18n['cb.queued.desc'][lang]}
        </p>
      )
    }

    return (
      <div className="restore-error" data-testid="restore-error-generic">
        <Alert type="error" message={backupsError(errorCode)} />
      </div>
    )
  }

  const statusItems: ListItem[] = [
    {
      id: 'last-snapshot',
      label: i18n['cb.status.last-snapshot'][lang],
      value: status?.lastSnapshotAt ? formatDate(status.lastSnapshotAt) : NO_VALUE,
    },
    {
      id: 'encryption',
      label: i18n['cb.summary.encryption'][lang],
      value: config?.encrypted ? i18n['cb.value.on'][lang] : i18n['cb.value.off'][lang],
    },
    {
      id: 'snapshot-count',
      label: i18n['cb.restore.status.snapshot-count'][lang],
      value: snapshotsUninitialized ? NO_VALUE : formatWithCommas(snapshotPage?.total ?? snapshots.length),
    },
  ]

  return (
    <Drawer
      className="restore-secure-backups-drawer"
      title={i18n['cb.restore.drawer.title'][lang]}
      onClose={onClose}
    >
      <Drawer.Section title={i18n['cb.status.title'][lang]}>
        <Card padding="thin">
          <List data-testid="restore-status" layout="compact" items={statusItems} />
        </Card>
      </Drawer.Section>

      <Drawer.Section title={i18n['cb.restore.snapshots.title'][lang]}>
        <p className="field-note">{i18n['cb.restore.desc'][lang]}</p>

        {needsPassphrase && (
          <FormField
            label={i18n['cb.encryption.passphrase.label'][lang]}
            labelFor="restore-secure-backups-passphrase"
          >
            <TextInput
              type="password"
              id="restore-secure-backups-passphrase"
              data-testid="restore-passphrase"
              value={passphrase}
              disabled={!canOperate || busy}
              onChange={(value) => {
                setPassphrase(value)
                setPassphraseError(null)
              }}
            />

            {!!passphraseError && (
              <p className="field-error" data-testid="restore-passphrase-error">{passphraseError}</p>
            )}

            <p className="field-note">{i18n['cb.restore.passphrase.desc'][lang]}</p>
          </FormField>
        )}

        {restoreRunning && progressCard}

        {errorNode()}

        <Card padding="thin">
          {snapshots.length
            ? <List data-testid="restore-snapshot-list" layout="compact" items={snapshotItems} />
            : (
              <p className="field-note" data-testid="restore-snapshots-empty">
                {snapshotsUninitialized
                  ? i18n['cb.restore.snapshots.loading'][lang]
                  : i18n['cb.restore.snapshots.empty'][lang]}
              </p>
            )
          }
        </Card>
      </Drawer.Section>

      {/* Typing the backup's name is the gate: a restore is long, spends the account's allowance,
          and cannot be called back once the Media Server has it. */}
      {!!pendingSnapshotId && !!config && (
        <Confirm
          title={i18n['cb.restore.confirm.title'][lang]}
          message={i18n['cb.restore.confirm.desc'][lang]}
          mustEnterText={config.name}
          loading={starting}
          confirmButtonIsDangerous={true}
          onClose={(confirmed) => {
            const snapshotId = pendingSnapshotId

            setPendingSnapshotId(null)

            if (confirmed) {
              handleConfirm(snapshotId)
            }
          }}
        />
      )}
    </Drawer>
  )
}

export default RestoreSecureBackupsDrawer
