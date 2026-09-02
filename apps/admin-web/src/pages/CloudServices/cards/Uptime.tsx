import { useEffect, useRef, useState } from 'react'
import { useSelector } from 'react-redux'
import clsx from 'clsx'

import CardGrid from '@cardinalapps/ui/src/components/layout/CardGrid'
import Icon from '@cardinalapps/ui/src/components/typography/Icon'
import H5 from '@cardinalapps/ui/src/components/typography/H5'
import ToggleSwitch from '@cardinalapps/ui/src/components/forms/ToggleSwitch'
import Button from '@cardinalapps/ui/src/components/interaction/Button'
import List from '@cardinalapps/ui/src/components/interaction/List'

import { settingsSelectors } from '@cardinalapps/ui/src/store/slices/settings'
import sync from '@cardinalapps/ui/src/store/slices/settings/thunks/sync'
import { cloudUserSelectors } from '@cardinalapps/ui/src/store/slices/cloudUser'
import { toastActions } from '@cardinalapps/ui/src/store/slices/toast'
import { useAppDispatch } from '@cardinalapps/ui/src/hooks/useAppDispatch'
import useHasCapability from '@cardinalapps/ui/src/hooks/useHasCapability'
import useServiceAccess from '@cardinalapps/ui/src/hooks/useServiceAccess'
import { CardinalApp } from '@cardinalapps/ui/src/lib/env/cardinal'
import { formatDate } from '@cardinalapps/ui/src/lib/formatting/time'

import {
  SERVICE_ACCESS_REQUIRED_CODE,
  UPTIME_FEATURE,
  serviceAccessIndicator,
} from '@cardinalapps/ui/src/lib/auth/serviceAccess'
import type { ServiceAccessIndicator } from '@cardinalapps/ui/src/lib/auth/serviceAccess'

import {
  parseUptimeError,
  useCheckInNowMutation,
  useDisableUptimeMutation,
  useEnableUptimeMutation,
  useGetUptimeStatusQuery,
} from '@cardinalapps/ui/src/store/apis/uptime'

import { ENABLE_UPTIME_SLUG } from '@cardinalapps/app-settings/src/admin/enable_uptime'

import ConfigureUptimeDrawer from '../ConfigureUptimeDrawer'

import i18n from '../i18n.json'

const ENABLE_REQUIRES_SUBSCRIPTION = false

const STATUS_POLL_MS = 20000

// The grants live in the cloud rather than on the LAN, so they are read a third as often
const GRANTS_POLL_MS = 60000

// What the Status row reports, and the attribute a spec reads it by
type UptimeState = 'off' | 'ok' | 'error' | 'pending' | 'awaiting-access'

// Card for the Uptime cloud service
function Uptime() {
  const dispatch = useAppDispatch()
  const settings = useSelector(settingsSelectors.current)
  const { lang } = settings
  const cloudLoggedIn = useSelector(cloudUserSelectors.loggedIn)
  const canRead = useHasCapability('ServerSettings.Read')
  const canUpdate = useHasCapability('ServerSettings.Update')

  const { features, refresh, retract } = useServiceAccess({ skip: !cloudLoggedIn })

  const [enableUptime] = useEnableUptimeMutation()
  const [disableUptime] = useDisableUptimeMutation()
  const [checkInNow, checkIn] = useCheckInNowMutation()

  const [showConfigure, setShowConfigure] = useState(false)
  const [saving, setSaving] = useState(false)
  const [refused, setRefused] = useState(false)

  const enabled = settings[ENABLE_UPTIME_SLUG] === true

  const { data: status } = useGetUptimeStatusQuery(undefined, {
    skip: !canRead || !enabled,
    pollingInterval: STATUS_POLL_MS,
    refetchOnFocus: true,
  })

  /* Every access claim the card makes comes through here. The Media Server records a refused enable
     as an enable, so a refusal this session is the queue entry the next grants read has yet to catch
     up with — but only where the grants have nothing else to say. */
  const read = serviceAccessIndicator(features, UPTIME_FEATURE)
  const indicator: ServiceAccessIndicator = refused && read === 'unavailable' ? 'queued' : read

  /* A decision, not a gap. The auth server leaves a denied grant untouched when a request is filed
     over it, so re-asking would be a silent no-op the card would keep repeating. */
  const declined = indicator === 'denied'

  /* The server has the owner's ask and nothing to check in with. It outranks a granted read: the
     grant is what the account may do, this is what the server can currently do. */
  const awaitingAccess = enabled && status?.awaitingAccess === true

  const queued = !declined && (indicator === 'queued' || awaitingAccess)

  /* The notice is a login prompt, so an account that already meets the bar shouldn't see it —
     including while the feature is off. */
  const meetsCriteria = cloudLoggedIn === true
  const criteriaNotice = meetsCriteria
    ? undefined
    : ENABLE_REQUIRES_SUBSCRIPTION
      ? i18n['cloud-service.criteria.subscribed'][lang]
      : i18n['cloud-service.criteria.free'][lang]

  const toast = (type: 'danger' | 'warning', title: string, body?: string) => dispatch(toastActions.addToQueue({
    type,
    title,
    ...(body ? { body } : {}),
    ttl: 10000,
    showClose: true,
  }))

  /* Not a settings write: the Media Server mints the credential with Cardinal Cloud and flips the
     setting itself once that lands, so the switch only moves after the settings are re-read. */
  const turnOn = async () => {
    setSaving(true)

    const result = await enableUptime()

    if ('error' in result) {
      /* A refusal is itself the queue entry — the cloud files the request while turning the attempt
         down — so it reports as a wait rather than as a failure. */
      const { code, message } = parseUptimeError(result.error)
      const wait = code === SERVICE_ACCESS_REQUIRED_CODE

      setRefused(wait)

      if (!wait) {
        toast('danger', i18n['up.enable.error'][lang], message ?? undefined)
      }
    } else {
      setRefused(false)
    }

    await dispatch(sync(CardinalApp.ADMIN))
    await refresh()

    setSaving(false)
  }

  /* Off on this server either way. A warning means the cloud could not be told, which is worth
     saying once but never worth blocking on. Switching off also withdraws the queue entry, so a
     server nobody is waiting on stops being counted as waiting. */
  const turnOff = async () => {
    setSaving(true)

    const result = await disableUptime()

    if ('error' in result) {
      toast('danger', i18n['up.disable.error'][lang], parseUptimeError(result.error).message ?? undefined)
    } else {
      if (result.data.warnings?.length) {
        toast('warning', i18n['up.disable.warnings.title'][lang], result.data.warnings.join(' '))
      }

      setRefused(false)
      await retract([UPTIME_FEATURE])
    }

    await dispatch(sync(CardinalApp.ADMIN))
    await refresh()

    setSaving(false)
  }

  /* Brings a check-in forward without touching the schedule. Nothing is said on success: the rows
     below are the answer, and they re-read themselves off the invalidated status. */
  const handleCheckIn = async () => {
    const result = await checkInNow()

    if ('error' in result) {
      toast('danger', i18n['up.check-in.error'][lang], parseUptimeError(result.error).message ?? undefined)
    }
  }

  // A call in flight holds the switch by ignoring clicks, not by locking it: the lock reads as a
  // downgrade and it flashes on every flip.
  const handleChange = (value: boolean) => {
    if (saving) return

    void (value ? turnOn() : turnOff())
  }

  /* Minting the credential takes a cloud account token, and the only one that is certain to still
     be good is the browser's own: the copy the server kept from the flip is minted for minutes
     while an approval takes days. So the enable is finished from here, once the account's grant
     says the mint would be accepted. Attempted once per wait — a refusal means the grant this read
     was stale, and asking again would only re-file the request the server is already waiting on. */
  const completedEnable = useRef(false)
  const shouldCompleteEnable = awaitingAccess
    && indicator === 'granted'
    && cloudLoggedIn === true
    && canUpdate
    && !saving

  useEffect(() => {
    if (!awaitingAccess) {
      completedEnable.current = false
      return
    }

    if (!shouldCompleteEnable || completedEnable.current) {
      return
    }

    completedEnable.current = true

    void (async () => {
      const result = await enableUptime()

      if ('error' in result) {
        // Anything that is not the access gate is worth another go on the next grants read
        if (parseUptimeError(result.error).code !== SERVICE_ACCESS_REQUIRED_CODE) {
          completedEnable.current = false
          return
        }

        setRefused(true)
      } else {
        setRefused(false)
      }

      await dispatch(sync(CardinalApp.ADMIN))
      await refresh()
    })()
    // `features` is a dep so a cleared attempt gets its retry on the next grants read, not sooner
  }, [awaitingAccess, shouldCompleteEnable, features, enableUptime, dispatch, refresh])

  /* Cardinal can grant the access long after the switch was flipped, and nothing tells this card
     when it happens, so a card that is waiting on one re-reads the grants on its own. */
  useEffect(() => {
    if (!cloudLoggedIn || !(queued || awaitingAccess)) {
      return
    }

    const id = setInterval(() => { void refresh() }, GRANTS_POLL_MS)

    return () => clearInterval(id)
  }, [cloudLoggedIn, queued, awaitingAccess, refresh])

  /* Off is a settled answer, and a cached status from before the flip must never outrank it. A
     server with no credential is not waiting on a check-in but on the access to send one, and
     neither the last failure nor the last acknowledgement describes that. A failure outranks an
     acknowledgement: the server keeps the last good check-in around, so a card reading both is a
     card whose check-ins have since started failing. */
  const state = ((): UptimeState => {
    if (!enabled) {
      return 'off'
    }

    if (awaitingAccess) {
      return 'awaiting-access'
    }

    if (status?.lastError) {
      return 'error'
    }

    return status?.lastAcknowledgedAt ? 'ok' : 'pending'
  })()

  const statusLabel = (): string => {
    switch (state) {
      case 'off':
        return i18n['up.card.status.off'][lang]

      case 'error':
        return i18n['up.card.status.error'][lang].replace('{date}', formatDate(status!.lastError!.at))

      case 'ok':
        return i18n['up.card.status.ok'][lang]

      case 'awaiting-access':
        return i18n['up.card.status.awaiting-access'][lang]

      default:
        return i18n['up.card.status.pending'][lang]
    }
  }

  /* One note at a time, and nothing is claimed about an account that has simply never asked: the
     status rows below already say what this server is doing. */
  const accessNote = (): { text: string, icon: string, failed?: boolean } | null => {
    if (queued) {
      return { text: i18n['up.queued.desc'][lang], icon: 'fas fa-info-circle' }
    }

    return declined
      ? { text: i18n['up.declined.desc'][lang], icon: 'fas fa-exclamation-circle', failed: true }
      : null
  }

  const note = accessNote()

  return (
    <CardGrid.Card
      size="m"
      className="cloud-service-card"
      /* `Card` renders `id` but drops anything it does not declare, so the card's own hook is an
         id. Its rows and controls carry testids of their own. */
      id="uptime-card"
      icon={<Icon fa="fas fa-heartbeat" />}
      header={
        <H5>{i18n['up.title'][lang]}</H5>
      }
      headerRight={
        <span className="card-controls">
          <ToggleSwitch
            name="enable-uptime"
            value={enabled}
            onChange={handleChange}
            /* An unqualified account cannot switch the service on; one that already has it on can
               still switch it off after a downgrade. The switch acts immediately, so it is held
               while the server answers rather than letting a second flip race the first. */
            disabled={(!meetsCriteria && !enabled) || !canUpdate}
          />
        </span>
      }
      footer={enabled
        ? (
          <span className="card-buttons">
            <Button
              type="button"
              data-testid="uptime-configure"
              onClick={() => setShowConfigure(true)}
            >
              {i18n['up.configure'][lang]}
            </Button>

            {/* Sending a check-in is the same write the switch is, so an account that cannot flip
                the switch cannot ask for one either */}
            {canUpdate && (
              <Button
                type="button"
                data-testid="uptime-check-in"
                animation={checkIn.isLoading ? 'loading' : undefined}
                disabled={checkIn.isLoading}
                onClick={() => void handleCheckIn()}
              >
                {i18n['up.check-in.button'][lang]}
              </Button>
            )}
          </span>
        )
        : criteriaNotice ?? i18n['up.footer.off'][lang]
      }
    >
      <div className="description">
        <p>{i18n['up.desc'][lang]}</p>
      </div>

      {note && (
        <p className={clsx('access-note', note.failed && 'failed')}>
          <Icon fa={note.icon} hoverType={null} />
          {note.text}
        </p>
      )}

      <List
        className="uptime-status"
        layout="compact"
        items={[
          {
            id: 'uptime-status',
            label: i18n['up.card.status.label'][lang],
            value: (
              <span className="status-value" data-testid="uptime-card-status" data-state={state}>
                {statusLabel()}
                {state === 'error' && (
                  <span className="status-detail">{status!.lastError!.message}</span>
                )}
              </span>
            ),
          },
          {
            id: 'uptime-last-seen',
            label: i18n['up.card.last-seen.label'][lang],
            value: (
              <span
                className="status-value"
                data-testid="uptime-card-last-seen"
                /* The date behind the formatted one, so a spec can read which check-in this is
                   without reading copy */
                data-at={status?.lastAcknowledgedAt ?? ''}
              >
                {status?.lastAcknowledgedAt
                  ? formatDate(status.lastAcknowledgedAt)
                  : i18n['up.card.last-seen.never'][lang]}
              </span>
            ),
          },
        ]}
      />

      {showConfigure && (
        <ConfigureUptimeDrawer onClose={() => setShowConfigure(false)} />
      )}
    </CardGrid.Card>
  )
}

export default Uptime
