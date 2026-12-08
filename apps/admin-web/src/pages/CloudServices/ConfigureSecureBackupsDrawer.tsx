import { useState } from 'react'
import { useSelector } from 'react-redux'
import { AnimatePresence, motion } from 'framer-motion'

import Card from '@cardinalapps/ui/src/components/layout/Card'
import Drawer from '@cardinalapps/ui/src/components/layout/Drawer'
import Modal from '@cardinalapps/ui/src/components/layout/Modal'
import Icon from '@cardinalapps/ui/src/components/typography/Icon'
import H5 from '@cardinalapps/ui/src/components/typography/H5'
import Form from '@cardinalapps/ui/src/components/forms/Form'
import FormField from '@cardinalapps/ui/src/components/forms/FormField'
import TextInput from '@cardinalapps/ui/src/components/forms/TextInput'
import Select from '@cardinalapps/ui/src/components/forms/Select'
import ToggleSwitch from '@cardinalapps/ui/src/components/forms/ToggleSwitch'
import Alert from '@cardinalapps/ui/src/components/interaction/Alert'
import Button from '@cardinalapps/ui/src/components/interaction/Button'
import LibrarySwitcher from '@cardinalapps/ui/src/components/features/AppHeader/componenets/LibrarySwitcher'

import { settingsSelectors } from '@cardinalapps/ui/src/store/slices/settings'
import { toastActions } from '@cardinalapps/ui/src/store/slices/toast'
import { useAppDispatch } from '@cardinalapps/ui/src/hooks/useAppDispatch'
import useHasCapability from '@cardinalapps/ui/src/hooks/useHasCapability'
import { SERVICE_ACCESS_REQUIRED_CODE } from '@cardinalapps/ui/src/lib/auth/serviceAccess'

import {
  parseBackupsError,
  takeRecoveryKit,
  useCreateBackupConfigMutation,
  useGetBackupConfigQuery,
} from '@cardinalapps/ui/src/store/apis/cloudBackups'
import type {
  CreateBackupConfigRequest,
  ScheduleUnit,
} from '@cardinalapps/ui/src/store/apis/cloudBackups'

import { SERVER_NAME_SLUG } from '@cardinalapps/app-settings/src/admin/server_name'
import { ENABLE_CLOUD_BACKUPS_SLUG } from '@cardinalapps/app-settings/src/admin/enable_cloud_backups'
import { ENABLE_CLOUD_BACKUPS_MUSIC_SLUG } from '@cardinalapps/app-settings/src/admin/enable_cloud_backups_music'
import { ENABLE_CLOUD_BACKUPS_PHOTOS_SLUG } from '@cardinalapps/app-settings/src/admin/enable_cloud_backups_photos'

import {
  SCHEDULE_EVERY_MAX,
  SCHEDULE_EVERY_MIN,
  SCHEDULE_UNITS,
  isValidTimeOfDay,
  previewRunTime,
  scheduleHasTimeOfDay,
  splitSentence,
} from './backupSchedule'

import i18n from './i18n.json'

const DEFAULT_SCHEDULE_EVERY = '1'
const DEFAULT_SCHEDULE_UNIT: ScheduleUnit = 'day'

/* An identifier rather than copy: what the backup service files this server's backup under when the
   server has not been named. Not translated for the same reason the server's own name is not. */
const FALLBACK_BACKUP_NAME = 'Cardinal Media Server'

type ConfigureSecureBackupsDrawerProps = {
  onClose: () => void,
  onAccessRefusal: (refused: boolean) => void,
}

// The one-time set-up: a schedule to create, and the recovery kit that creating it mints
function ConfigureSecureBackupsDrawer({ onClose, onAccessRefusal }: ConfigureSecureBackupsDrawerProps) {
  const dispatch = useAppDispatch()
  const settings = useSelector(settingsSelectors.current)
  const { lang } = settings
  const canUpdate = useHasCapability('ServerSettings.Update')

  const enabled = settings[ENABLE_CLOUD_BACKUPS_SLUG] === true
  const musicEnabled = enabled && settings[ENABLE_CLOUD_BACKUPS_MUSIC_SLUG] === true
  const photosEnabled = enabled && settings[ENABLE_CLOUD_BACKUPS_PHOTOS_SLUG] === true

  /* A server backs itself up once, so there is nothing for a name to tell apart and no field to
     ask for one. Registration still takes a name, and this server's own is what it should be
     known by wherever the backup is listed. */
  const backupName = String(settings[SERVER_NAME_SLUG] ?? '').trim() || FALLBACK_BACKUP_NAME

  const { data: config } = useGetBackupConfigQuery()

  /* The card only reaches this drawer while there is nothing to create. A backup that turns up
     anyway — one this server saved from another session — leaves the form standing but untouchable
     rather than offering to post a second one over it. */
  const editable = canUpdate && !config

  const [createBackupConfig, { isLoading: creating }] = useCreateBackupConfigMutation()

  const [every, setEvery] = useState(DEFAULT_SCHEDULE_EVERY)
  const [unit, setUnit] = useState<ScheduleUnit>(DEFAULT_SCHEDULE_UNIT)
  const [autoTime, setAutoTime] = useState(true)
  const [timeOfDay, setTimeOfDay] = useState('')
  const [libraryIds, setLibraryIds] = useState<string[]>([])
  const [longTerm, setLongTerm] = useState(false)

  /* Cardinal is the only destination that carries a backup today, so it is the one that is on. The
     rest are switchable so the shape of the choice is visible, and none of them reach the payload. */
  const [toCardinal, setToCardinal] = useState(true)
  const [ownStorage, setOwnStorage] = useState(false)

  const [encrypt, setEncrypt] = useState(false)
  const [passphrase, setPassphrase] = useState('')
  const [showPassphraseModal, setShowPassphraseModal] = useState(false)
  const [passphraseDraft, setPassphraseDraft] = useState('')
  const [passphraseConfirm, setPassphraseConfirm] = useState('')
  const [passphraseError, setPassphraseError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [refusedNotice, setRefusedNotice] = useState(false)
  const [recoveryKit, setRecoveryKit] = useState<string | null>(null)
  const [kitDownloaded, setKitDownloaded] = useState(false)

  /* The Media Server stamps the schedule's anchor when it saves it, and the run time is derived
     from that anchor — so the preview is taken once, when the form opens, rather than crawling
     forward a minute at a time while the form is filled in. */
  const [anchor] = useState(() => new Date())

  const timed = scheduleHasTimeOfDay(unit)
  const runTimePreview = previewRunTime(anchor, unit)

  const unitLabel = (candidate: ScheduleUnit, count: number): string =>
    i18n[`cb.schedule.unit.${candidate}.${count === 1 ? 'one' : 'other'}`][lang]

  const backupsError = (code: string): string =>
    i18n[`cb.error.${code}`]?.[lang] ?? i18n['cb.error.unknown'][lang]

  const downloadRecoveryKit = () => {
    if (!recoveryKit) {
      return
    }

    const url = URL.createObjectURL(new Blob([recoveryKit], { type: 'text/plain' }))
    const link = document.createElement('a')

    link.href = url
    link.download = i18n['cb.kit.filename'][lang]
    link.click()

    URL.revokeObjectURL(url)
    setKitDownloaded(true)
  }

  /* The kit is minted once and never served again, so leaving the drawer without it is not an
     outcome on offer: closing hands over the file first. */
  const handleClose = () => {
    if (recoveryKit && !kitDownloaded) {
      downloadRecoveryKit()
    }

    onClose()
  }

  /* Encryption is only ever armed by the modal seeing a confirmed passphrase, so switching it on is
     a request to open the modal rather than the answer itself. */
  const handleEncryptToggle = (value: boolean) => {
    if (!value) {
      setEncrypt(false)
      setPassphrase('')
      return
    }

    setPassphraseDraft('')
    setPassphraseConfirm('')
    setPassphraseError(null)
    setShowPassphraseModal(true)
  }

  // Backing out of the modal is a decision, not a dead end: the backup goes ahead unencrypted
  const cancelPassphrase = () => {
    setShowPassphraseModal(false)
    setEncrypt(false)
    setPassphrase('')
    setPassphraseDraft('')
    setPassphraseConfirm('')
    setPassphraseError(null)
  }

  const confirmPassphrase = (e?: { stopPropagation?: () => void }) => {
    // The modal's form nests inside the drawer's in the React tree, and synthetic submits
    // propagate through portals — without this the drawer form also submits.
    e?.stopPropagation?.()

    if (!passphraseDraft) {
      setPassphraseError(i18n['cb.encryption.missing'][lang])
      return
    }

    if (passphraseDraft !== passphraseConfirm) {
      setPassphraseError(i18n['cb.encryption.mismatch'][lang])
      return
    }

    setPassphrase(passphraseDraft)
    setEncrypt(true)
    setPassphraseError(null)
    setShowPassphraseModal(false)
  }

  const handleSetUp = async () => {
    if (timed && !autoTime && !isValidTimeOfDay(timeOfDay)) {
      setFormError(i18n['cb.schedule.time.invalid'][lang])
      return
    }

    setFormError(null)

    const request: CreateBackupConfigRequest = {
      name: backupName,
      target: 'cardinal',
      scheduleEvery: Number(every),
      scheduleUnit: unit,
      ...(timed && !autoTime ? { scheduleTimeOfDay: timeOfDay } : {}),
      ...(libraryIds.length ? { libraryIds } : {}),
      sectionMusic: musicEnabled,
      sectionPhotos: photosEnabled,
      storageClass: longTerm ? 'long_term' : 'standard',
      encrypted: encrypt,
      ...(encrypt ? { passphrase } : {}),
      enabled: true,
    }

    const result = await createBackupConfig(request)

    if ('error' in result) {
      const { code } = parseBackupsError(result.error)

      /* The cloud files the request while turning the attempt down, so this is the queue entry
         rather than a failure the form should report against a field. */
      if (code === SERVICE_ACCESS_REQUIRED_CODE) {
        onAccessRefusal(true)
        setRefusedNotice(true)

        /* The note below the title explains the queue for as long as the drawer is open, but it
           says nothing about *when* — a refusal has to announce itself at the moment it happens. */
        dispatch(toastActions.addToQueue({
          type: 'warning',
          title: i18n['cb.queued.desc'][lang],
          ttl: 10000,
          showClose: true,
        }))

        return
      }

      setFormError(backupsError(code))
      return
    }

    onAccessRefusal(false)
    setRefusedNotice(false)
    setPassphrase('')
    setPassphraseDraft('')
    setPassphraseConfirm('')
    setRecoveryKit(takeRecoveryKit())
  }

  const everyOptions = Array.from(
    { length: SCHEDULE_EVERY_MAX - SCHEDULE_EVERY_MIN + 1 },
    (_, index) => String(SCHEDULE_EVERY_MIN + index),
  ).map((value) => ({ label: value, value }))

  const unitOptions = SCHEDULE_UNITS.map((candidate) => ({
    label: unitLabel(candidate, Number(every)),
    value: candidate,
  }))

  const scheduleSlot = (slot: string) => {
    if (slot === 'every') {
      return (
        <Select
          key="every"
          className="schedule-slot"
          name="scheduleEvery"
          multi={false}
          noGrow
          size="m"
          value={every}
          options={everyOptions}
          onChange={(value) => value && setEvery(value)}
        />
      )
    }

    if (slot === 'unit') {
      return (
        <Select
          key="unit"
          className="schedule-slot"
          name="scheduleUnit"
          multi={false}
          noGrow
          size="m"
          value={unit}
          options={unitOptions}
          onChange={(value) => value && setUnit(value as ScheduleUnit)}
        />
      )
    }

    return null
  }

  const setUpForm = (
    <Form className="secure-backups-setup-form" onSubmit={handleSetUp}>
      <FormField label={i18n['cb.schedule.label'][lang]} labelAsSpan={true}>
        <div className="schedule-sentence" data-testid="secure-backups-schedule">
          {splitSentence(i18n['cb.schedule.sentence'][lang]).map((part, index) => (
            'slot' in part
              ? scheduleSlot(part.slot)
              : <span className="schedule-text" key={`text-${index}`}>{part.text}</span>
          ))}
        </div>
      </FormField>

      {/* An hourly schedule runs too often for a time of day to describe it */}
      {timed && (
        <div className="auto-time">
          <ToggleSwitch
            name="automatic-backup-time"
            title={i18n['cb.schedule.auto-time.title'][lang]}
            description={runTimePreview
              ? i18n['cb.schedule.auto-time.desc'][lang].replace('{time}', runTimePreview)
              : undefined}
            layout="box"
            value={autoTime}
            disabled={!editable}
            onChange={setAutoTime}
          />

          {!autoTime && (
            <FormField label={i18n['cb.schedule.time.label'][lang]} labelFor="secure-backups-time">
              <TextInput
                type="time"
                name="scheduleTimeOfDay"
                id="secure-backups-time"
                value={timeOfDay}
                disabled={!editable}
                onChange={setTimeOfDay}
              />
            </FormField>
          )}
        </div>
      )}

      <FormField label={i18n['cb.libraries.label'][lang]} labelAsSpan={true}>
        {/* Every library on this server holds music today; Photos is switched on as a whole below */}
        <LibrarySwitcher
          alwaysShow
          size="m"
          selectPlaceholder={i18n['cb.libraries.placeholder'][lang]}
          value={libraryIds}
          onChange={setLibraryIds}
        />
      </FormField>

      <FormField label={i18n['cb.destination.label'][lang]} labelAsSpan={true}>
        <ToggleSwitch
          name="destination-cardinal"
          title={i18n['cb.target.cardinal'][lang]}
          layout="box"
          value={toCardinal}
          disabled={!editable}
          onChange={setToCardinal}
        />

        <ToggleSwitch
          name="destination-own-storage"
          title={i18n['cb.destination.byo.title'][lang]}
          layout="box"
          value={ownStorage}
          disabled={!editable}
          onChange={setOwnStorage}
        />

        <AnimatePresence initial={false}>
          {ownStorage && (
            <motion.div
              className="own-storage-providers"
              data-testid="secure-backups-own-storage-providers"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
            >
              <ToggleSwitch
                name="destination-backblaze"
                title={i18n['cb.destination.backblaze'][lang]}
                layout="box"
                value={false}
                disabled
              />
            </motion.div>
          )}
        </AnimatePresence>
      </FormField>

      <ToggleSwitch
        name="long-term-storage"
        title={i18n['cb.lts.title'][lang]}
        description={i18n['cb.lts.desc'][lang]}
        layout="box"
        value={longTerm}
        disabled={!editable}
        onChange={setLongTerm}
      />

      <ToggleSwitch
        name="end-to-end-encryption"
        title={i18n['cb.encryption.title'][lang]}
        description={encrypt
          ? i18n['cb.encryption.set'][lang]
          : i18n['cb.encryption.desc'][lang]}
        layout="box"
        value={encrypt}
        disabled={!editable}
        onChange={handleEncryptToggle}
      />

      {/* Portals out of this form, so its own form element is never nested inside one */}
      {showPassphraseModal && (
        <Modal
          header={<H5>{i18n['cb.encryption.title'][lang]}</H5>}
          onClose={cancelPassphrase}
        >
          <Alert type="neutral" message={i18n['cb.encryption.warning'][lang]} />

          <Form
            className="passphrase-form"
            description={i18n['cb.encryption.desc'][lang]}
            onSubmit={confirmPassphrase}
            controls={
              <Button data-testid="secure-backups-passphrase-save" type="submit">
                {i18n['cb.encryption.save'][lang]}
              </Button>
            }
          >

            <FormField label={i18n['cb.encryption.passphrase.label'][lang]} labelFor="secure-backups-passphrase">
              <TextInput
                type="password"
                id="secure-backups-passphrase"
                value={passphraseDraft}
                onChange={setPassphraseDraft}
              />
            </FormField>

            <FormField label={i18n['cb.encryption.confirm.label'][lang]} labelFor="secure-backups-passphrase-confirm">
              <TextInput
                type="password"
                id="secure-backups-passphrase-confirm"
                value={passphraseConfirm}
                onChange={setPassphraseConfirm}
              />
            </FormField>

            {!!passphraseError && (
              <Alert type="error" message={passphraseError} />
            )}
          </Form>
        </Modal>
      )}

      {/* Beside the button that produced it — the form is long enough that the top of it is off
          screen by the time anything is submitted */}
      {!!formError && (
        <Alert type="error" message={formError} />
      )}

      <footer>
        <Button
          data-testid="secure-backups-setup-submit"
          type="submit"
          textual
          disabled={!editable || creating}
        >
          {i18n['cb.setup.submit'][lang]}
        </Button>
      </footer>
    </Form>
  )

  const recoveryKitStep = (
    <Card padding="thin" className="recovery-kit">
      <p className="field-note">{i18n['cb.kit.desc'][lang]}</p>

      <pre className="recovery-kit-material" data-testid="secure-backups-recovery-kit">{recoveryKit}</pre>

      <footer>
        <Button data-testid="secure-backups-kit-download" onClick={downloadRecoveryKit}>
          {i18n['cb.kit.download'][lang]}
        </Button>
        <Button
          data-testid="secure-backups-kit-finish"
          textual
          disabled={!kitDownloaded}
          onClick={() => setRecoveryKit(null)}
        >
          {i18n['cb.kit.finish'][lang]}
        </Button>
      </footer>

      {kitDownloaded && <Alert type="info" message={i18n['cb.kit.downloaded'][lang]} />}
    </Card>
  )

  return (
    <Drawer
      className="configure-secure-backups-drawer"
      width="l"
      title={i18n['cb.drawer.title'][lang]}
      onClose={handleClose}
    >
      {recoveryKit
        ? (
          <Drawer.Section title={i18n['cb.kit.title'][lang]}>
            {recoveryKitStep}
          </Drawer.Section>
        )
        : (
          <Drawer.Section title={i18n['cb.create-schedule.title'][lang]}>
            {refusedNotice && (
              <p className="access-note">
                <Icon fa="fas fa-info-circle" hoverType={null} />
                {i18n['cb.queued.desc'][lang]}
              </p>
            )}

            {setUpForm}
          </Drawer.Section>
        )
      }
    </Drawer>
  )
}

export default ConfigureSecureBackupsDrawer
