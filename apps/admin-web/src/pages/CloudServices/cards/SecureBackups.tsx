import { useEffect, useState } from 'react'
import { useSelector } from 'react-redux'
import clsx from 'clsx'

import CardGrid from '@cardinalapps/ui/src/components/layout/CardGrid'
import Icon from '@cardinalapps/ui/src/components/typography/Icon'
import H5 from '@cardinalapps/ui/src/components/typography/H5'
import ToggleSwitch from '@cardinalapps/ui/src/components/forms/ToggleSwitch'
import Button from '@cardinalapps/ui/src/components/interaction/Button'
import Confirm from '@cardinalapps/ui/src/components/interaction/Confirm'
import List from '@cardinalapps/ui/src/components/interaction/List'
import type { ListItem } from '@cardinalapps/ui/src/components/interaction/List/List'

import { settingsSelectors } from '@cardinalapps/ui/src/store/slices/settings'
import set from '@cardinalapps/ui/src/store/slices/settings/thunks/set'
import sync from '@cardinalapps/ui/src/store/slices/settings/thunks/sync'
import { cloudUserSelectors } from '@cardinalapps/ui/src/store/slices/cloudUser'
import { SubscriptionTierSlug } from '@cardinalapps/products/src/subscriptions'
import { useAppDispatch } from '@cardinalapps/ui/src/hooks/useAppDispatch'
import useHasCapability from '@cardinalapps/ui/src/hooks/useHasCapability'
import useServiceAccess from '@cardinalapps/ui/src/hooks/useServiceAccess'
import { CardinalApp } from '@cardinalapps/ui/src/lib/env/cardinal'
import { mediaServerUserSelectors } from '@cardinalapps/ui/src/store/slices/mediaServerUser'
import { formatDate } from '@cardinalapps/ui/src/lib/formatting/time'

import {
  CLOUD_BACKUPS_FEATURE,
  serviceAccessIndicator,
} from '@cardinalapps/ui/src/lib/auth/serviceAccess'
import type { ServiceAccessIndicator } from '@cardinalapps/ui/src/lib/auth/serviceAccess'

import {
  useGetBackupConfigQuery,
  useGetBackupStatusQuery,
} from '@cardinalapps/ui/src/store/apis/cloudBackups'
import type {
  BackupConfigView,
  ScheduleUnit,
} from '@cardinalapps/ui/src/store/apis/cloudBackups'

import { ENABLE_CLOUD_BACKUPS_SLUG } from '@cardinalapps/app-settings/src/admin/enable_cloud_backups'

import ReloadButton from '../../../components/ReloadButton'

import BackupStatusDrawer from '../BackupStatusDrawer'
import ConfigureSecureBackupsDrawer from '../ConfigureSecureBackupsDrawer'
import RestoreSecureBackupsDrawer from '../RestoreSecureBackupsDrawer'

import i18n from '../i18n.json'

// What a row reports when there is no settled answer to give, rather than a guess
const NO_VALUE = '-'

const ENABLE_REQUIRES_SUBSCRIPTION = true

const STATUS_POLL_MS = 20000

// The grants live in the cloud rather than on the LAN, so they are read a third as often
const GRANTS_POLL_MS = 60000

// Card for the Secure Backups cloud service
function SecureBackups() {
  const dispatch = useAppDispatch()
  const settings = useSelector(settingsSelectors.current)
  const { lang } = settings
  const cloudLoggedIn = useSelector(cloudUserSelectors.loggedIn)
  const cloudUser = useSelector(cloudUserSelectors.current)
  /* `loggedIn` only settles once a session check runs, so a pure local-IDP session sits at null
     forever. Whether this local user is cloud-linked is canonically their `cardinalId`. */
  const localUser = useSelector(mediaServerUserSelectors.current)
  const cloudSignedOut = cloudLoggedIn === false || (cloudLoggedIn === null && !localUser?.cardinalId)
  const canUpdate = useHasCapability('ServerSettings.Update')

  const { features, error: accessUnreadable, refresh, retract } = useServiceAccess({ skip: !cloudLoggedIn })

  const [showRequestAccess, setShowRequestAccess] = useState(false)
  const [showConfirmDisable, setShowConfirmDisable] = useState(false)
  const [showCreateSchedule, setShowCreateSchedule] = useState(false)
  const [showStatus, setShowStatus] = useState(false)
  const [showRestore, setShowRestore] = useState(false)
  const [saving, setSaving] = useState(false)
  const [refused, setRefused] = useState(false)
  const [refreshing, setRefreshing] = useState(false)

  const enabled = settings[ENABLE_CLOUD_BACKUPS_SLUG] === true

  /* Every access claim the card makes comes through here, so a row's icon and the note above it can
     never describe different states. The cloud files the request while turning a set-up attempt
     down, so a refusal this session is the queue entry the next grants read has yet to catch up
     with. */
  const pathIndicator = (): ServiceAccessIndicator => {
    const indicator = serviceAccessIndicator(features, CLOUD_BACKUPS_FEATURE)

    return refused && indicator === 'unavailable' ? 'queued' : indicator
  }

  const indicator = pathIndicator()
  const queued = indicator === 'queued'

  /* A decision, not a gap. The auth server leaves a denied grant untouched when a request is filed
     over it, so re-asking would be a silent no-op the card would keep repeating. */
  const declined = indicator === 'denied'

  /* Settings that say Secure Backups is on while Cardinal has granted nothing — either a refusal or
     the state a stale localStorage leaves behind. An unreadable cloud is not an answer. */
  const unavailable = enabled && !accessUnreadable && ['unavailable', 'denied'].includes(indicator)

  /* An unreachable cloud IDP leaves the card holding no answer, but only for a session that could
     have gotten one — a signed-out session has nothing to read and gets no note at all. */
  const unknownAccess = enabled && !cloudSignedOut && accessUnreadable

  /* Display data only — the switch keeps reading the settings slice. An empty list is how "not set
     up yet" arrives, which is what the footer branches on. */
  const {
    data: config,
    refetch: refetchConfig,
    isUninitialized: configUninitialized,
  } = useGetBackupConfigQuery(undefined, { skip: !canUpdate || !enabled })

  const configId = config?.backupConfigId ?? ''

  const {
    data: status,
    refetch: refetchStatus,
    isUninitialized: statusUninitialized,
  } = useGetBackupStatusQuery(configId, {
    skip: !canUpdate || !configId,
    pollingInterval: STATUS_POLL_MS,
    refetchOnFocus: true,
  })

  // A backup that exists is proof the refused set-up has since been granted, so the wait can end
  useEffect(() => {
    if (config) {
      setRefused(false)
    }
  }, [config])

  /* Cardinal can decide the grant long before this server asks for anything again, so the wait
     states re-read it on their own rather than sitting on a stale answer until the next reload. */
  useEffect(() => {
    if (!cloudLoggedIn || !(enabled || queued)) {
      return
    }

    const id = setInterval(() => { void refresh() }, GRANTS_POLL_MS)

    return () => clearInterval(id)
  }, [cloudLoggedIn, enabled, queued, refresh])

  /* Every source the card paints from, re-read together so none of them can be the stale one.
     Refetching a query that never started throws, so each query's own flag decides. */
  const reload = () => {
    setRefreshing(true)

    return Promise.all([
      configUninitialized ? Promise.resolve() : refetchConfig(),
      statusUninitialized ? Promise.resolve() : refetchStatus(),
      refresh(),
      dispatch(sync(CardinalApp.ADMIN)),
    ]).finally(() => setRefreshing(false))
  }

  /* The notice is a login prompt, so an account that already meets the bar shouldn't see it —
     including while the feature is off. */
  const meetsCriteria = cloudLoggedIn === true
    && (!ENABLE_REQUIRES_SUBSCRIPTION
      || (!!cloudUser.subscription && cloudUser.subscription !== SubscriptionTierSlug.FREE))
  const criteriaNotice = meetsCriteria
    ? undefined
    : ENABLE_REQUIRES_SUBSCRIPTION
      ? i18n['cloud-service.criteria.subscribed'][lang]
      : i18n['cloud-service.criteria.free'][lang]

  /* Nothing is minted by the switch itself — the credential is issued when a backup is set up, and
     that is where a refusal turns into a queue entry. So this stays a plain settings write. */
  const setCloudBackups = async (value: boolean) => {
    setSaving(true)

    await dispatch(set({
      settings: { [ENABLE_CLOUD_BACKUPS_SLUG]: value },
      app: CardinalApp.ADMIN,
    }))

    if (!value) {
      setRefused(false)
      await retract([CLOUD_BACKUPS_FEATURE])
    }

    await dispatch(sync(CardinalApp.ADMIN))
    await refresh()
    setSaving(false)
    setShowRequestAccess(false)
    setShowConfirmDisable(false)
  }

  const handleChange = (value: boolean) => {
    if (value) {
      setShowRequestAccess(true)
    } else {
      setShowConfirmDisable(true)
    }
  }

  /* One note at a time, so the card cannot claim a queue and an outage in the same breath. Proof
     first: a queue entry the card watched itself outranks anything read from grants, and a cloud
     the card could not read at all outranks a verdict it would be inventing. */
  const accessNote = (): { text: string, icon: string, failed?: boolean } | null => {
    if (queued) {
      return { text: i18n['cb.queued.desc'][lang], icon: 'fas fa-info-circle' }
    }

    if (unknownAccess) {
      return { text: i18n['cb.unknown.desc'][lang], icon: 'fas fa-question-circle' }
    }

    if (!unavailable) {
      return null
    }

    return declined
      ? { text: i18n['cb.declined.desc'][lang], icon: 'fas fa-exclamation-circle', failed: true }
      : { text: i18n['cb.unavailable.desc'][lang], icon: 'fas fa-info-circle' }
  }

  const note = accessNote()
  const running = !!status?.currentJob

  // The saved backup's own switch, which is what stops and starts its scheduled runs
  const scheduled = config?.enabled !== false

  const statusLabel = (): string => {
    // Off is a settled answer, and a cached state from before the flip must never outrank it
    if (!enabled) {
      return i18n['cb.card.status.disabled'][lang]
    }

    if (running) {
      return i18n['cb.card.status.running'][lang]
    }

    if (!config) {
      return configUninitialized ? NO_VALUE : i18n['cb.card.status.not-set-up'][lang]
    }

    return scheduled ? i18n['cb.card.status.ready'][lang] : i18n['cb.card.status.no-schedule'][lang]
  }

  /* No backup means no run to report, whatever the status query still holds from the one that was
     reset away — the row would otherwise date a backup this server no longer has. */
  const lastBackup = config
    ? status?.lastSnapshotAt ?? status?.lastRunAt ?? config.lastSnapshotAt ?? null
    : null

  const unitLabel = (candidate: ScheduleUnit, count: number): string =>
    i18n[`cb.schedule.unit.${candidate}.${count === 1 ? 'one' : 'other'}`][lang]

  /* The cadence survives being switched off, so a stopped schedule still reads as the one that
     resuming brings back rather than as an empty row. */
  const scheduleValue = (saved: BackupConfigView): string => {
    const sentence = i18n['cb.schedule.sentence'][lang]
      .replace('{every}', String(saved.scheduleEvery))
      .replace('{unit}', unitLabel(saved.scheduleUnit, saved.scheduleEvery))

    const timed = saved.scheduleTimeOfDay
      ? i18n['cb.summary.schedule-at'][lang]
        .replace('{sentence}', sentence)
        .replace('{time}', saved.scheduleTimeOfDay)
      : sentence

    return saved.enabled
      ? timed
      : i18n['cb.summary.schedule-off'][lang].replace('{sentence}', timed)
  }

  // What the backup was set up to do, which used to be the Status drawer's opening section
  const summaryItems = (saved: BackupConfigView): ListItem[] => [
    { id: 'schedule', label: i18n['cb.summary.schedule'][lang], value: scheduleValue(saved) },
    { id: 'target', label: i18n['cb.summary.target'][lang], value: i18n['cb.target.cardinal'][lang] },
    {
      id: 'storage-class',
      label: i18n['cb.summary.storage-class'][lang],
      value: saved.storageClass === 'long_term' ? i18n['cb.value.on'][lang] : i18n['cb.value.off'][lang],
    },
    {
      id: 'encryption',
      label: i18n['cb.summary.encryption'][lang],
      value: saved.encrypted ? i18n['cb.value.on'][lang] : i18n['cb.value.off'][lang],
    },
  ]

  return (
    <CardGrid.Card
      size="m"
      className="cloud-service-card"
      /* `Card` renders `id` but drops anything it does not declare, so the card's own hook is an
         id. Its rows and controls carry testids of their own. */
      id="secure-backups-card"
      icon={<Icon fa="fas fa-archive" />}
      header={
        <H5>{i18n['cb.title'][lang]}</H5>
      }
      headerRight={
        <span className="card-controls">
          <ReloadButton title={i18n['cb.reload'][lang]} onClick={reload} />
          <ToggleSwitch
            name="enable-cloud-backups"
            value={enabled}
            onChange={handleChange}
            /* An unqualified account cannot switch the service on; one that already has it on can
               still switch it off after a downgrade. */
            disabled={(!meetsCriteria && !enabled) || !canUpdate}
          />
        </span>
      }
      footer={enabled
        ? (config
          ? (
            <span className="card-buttons">
              {/* Running a backup by hand and stopping the schedule live behind this, next to the
                  status they act on */}
              <Button
                type="button"
                data-testid="secure-backups-configure"
                onClick={() => setShowStatus(true)}
              >
                {i18n['cb.configure'][lang]}
              </Button>

              {/* Restoring is its own drawer, opened from here rather than buried inside Configure */}
              <Button
                type="button"
                data-testid="secure-backups-restore"
                onClick={() => setShowRestore(true)}
              >
                {i18n['cb.restore'][lang]}
              </Button>
            </span>
          )
          /* Setting one up is what files the access request, so an ungranted account has to be able
             to reach it. Only a request already in the queue and a refused one have nothing to gain
             from asking again; both explain themselves in the note above. Setting up mints the
             credential with the admin's cloud account, so a local-only session cannot do it. */
          : (!meetsCriteria
            ? criteriaNotice
            : (!queued && !declined && (
              <Button
                type="button"
                data-testid="secure-backups-setup"
                onClick={() => setShowCreateSchedule(true)}
              >
                {i18n['cb.create-schedule'][lang]}
              </Button>
            )))
        )
        : criteriaNotice
      }
    >
      <div className="description">
        <p>{i18n['cb.desc'][lang]}</p>
      </div>

      {note && (
        <p className={clsx('access-note', note.failed && 'failed')}>
          <Icon fa={note.icon} hoverType={null} />
          {note.text}
        </p>
      )}

      <List
        className="secure-backups-status"
        data-testid="secure-backups-card-status"
        layout="compact"
        items={[
          {
            id: 'backup-status',
            label: i18n['cb.card.status.label'][lang],
            value: (
              <span className="status-value">
                {(refreshing || running) && (
                  <Icon fa="fas fa-circle-notch fa-spin" hoverType={null} />
                )}
                {statusLabel()}
              </span>
            ),
          },
          {
            id: 'last-backup',
            label: i18n['cb.card.last-backup.label'][lang],
            value: lastBackup ? formatDate(lastBackup) : i18n['cb.card.last-backup.never'][lang],
          },
          ...(config ? summaryItems(config) : []),
        ]}
      />

      {showRequestAccess && (
        <Confirm
          title={i18n['cb.request-access.title'][lang]}
          message={i18n['cb.request-access.desc-p1'][lang]}
          loading={saving}
          onClose={(confirmed) => {
            if (confirmed) {
              setCloudBackups(true)
            } else {
              setShowRequestAccess(false)
            }
          }}
        />
      )}

      {showConfirmDisable && (
        <Confirm
          title={i18n['cb.confirm-disable.title'][lang]}
          message={i18n['cb.confirm-disable.desc'][lang]}
          loading={saving}
          confirmButtonIsDangerous={true}
          onClose={(confirmed) => {
            if (confirmed) {
              setCloudBackups(false)
            } else {
              setShowConfirmDisable(false)
            }
          }}
        />
      )}

      {showCreateSchedule && (
        <ConfigureSecureBackupsDrawer
          onClose={() => setShowCreateSchedule(false)}
          onAccessRefusal={setRefused}
        />
      )}

      {showStatus && (
        <BackupStatusDrawer onClose={() => setShowStatus(false)} />
      )}

      {showRestore && (
        <RestoreSecureBackupsDrawer onClose={() => setShowRestore(false)} />
      )}
    </CardGrid.Card>
  )
}

export default SecureBackups
