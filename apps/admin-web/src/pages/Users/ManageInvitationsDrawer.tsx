import { useSelector } from 'react-redux'

import Drawer from '@cardinalapps/ui/src/components/layout/Drawer'
import Alert from '@cardinalapps/ui/src/components/interaction/Alert'

import UserInvitations from './InviteUser'
import InvitationLinks from './InviteLink'

import { settingsSelectors } from '@cardinalapps/ui/src/store/slices/settings'
import { formatDate, formatTimeUntil } from '@cardinalapps/ui/src/lib/formatting/time'
import { seatsAreFull, useGetLicensingSeatsQuery } from '@cardinalapps/ui/src/store/apis/licensing'

import i18n from './i18n.json'

import './styles.css'

type ManageInvitationsDrawerProps = {
  onClose: () => void,
}

export type DrawIntitationTabType = {
  getExpiration: (date: Date, title?: boolean) => string,
}

function ManageInvitationsDrawer({ onClose }: ManageInvitationsDrawerProps) {
  const { lang } = useSelector(settingsSelectors.current)
  const { data: seats } = useGetLicensingSeatsQuery()
  const full = seatsAreFull(seats)

  const getExpiration = (expiresAt, title = false) => {
    if (new Date(expiresAt).getTime() < Date.now()) {
      return i18n['users.invite.expired'][lang]
    } else {
      if (title) {
        return i18n['users.invite.expires-at'][lang] + ' ' + formatDate(expiresAt.toString())
      } else {
        return i18n['users.invite.expires-in'][lang] + ' ' + formatTimeUntil(expiresAt.toString())
      }
    }
  }

  return (
    <Drawer
      className="manage-invitations"
      onClose={onClose}
      title={i18n['users.invite-links.manage-title'][lang]}
    >
      {!!seats && (
        <Drawer.Section className="invitation-seats">
          {/* A warning, not a lock: the count can be stale, and the server refuses a create itself when it is full */}
          <div data-testid="invitation-seats" data-used={seats.used} data-total={seats.total} data-full={full}>
            <p>
              {i18n['users.invite.seats'][lang]
                .replace('{used}', () => String(seats.used))
                .replace('{total}', () => String(seats.total))}
            </p>
            {full && <Alert type="warning" message={i18n['users.invite.seats.full'][lang]} />}
          </div>
        </Drawer.Section>
      )}
      <Drawer.Tabs
        labels={[
          i18n['users.invite-links.tabs.by-username'][lang],
          i18n['users.invite-links.tabs.by-link'][lang],
        ]}
      >
        <Drawer.Tab index={0}>
          <UserInvitations
            getExpiration={getExpiration}
          />
        </Drawer.Tab>

        <Drawer.Tab index={1}>
          <InvitationLinks
            getExpiration={getExpiration}
          />
        </Drawer.Tab>
      </Drawer.Tabs>
    </Drawer>
  )
}

export default ManageInvitationsDrawer
