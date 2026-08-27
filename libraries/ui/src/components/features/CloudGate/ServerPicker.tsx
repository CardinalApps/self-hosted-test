import clsx from 'clsx'

import Icon from '../../typography/Icon'
import type { Languages } from '../../../types/i18n'
import type { CloudServerOption } from './servers'

import i18n from './i18n'

type ServerPickerProps = {
  servers: CloudServerOption[],
  lang: Languages,
  onSelect: (server: CloudServerOption) => void,
}

const formatLastSeen = (lastSeen: string | undefined, lang: Languages): string => {
  const parsed = lastSeen ? Date.parse(lastSeen) : NaN

  if (Number.isNaN(parsed)) {
    return i18n['cloud-gate.picker.never-seen'][lang]
  }

  return i18n['cloud-gate.picker.last-seen'][lang].replace('{date}', new Date(parsed).toLocaleDateString())
}

/**
 * The list of Media Servers this Cardinal account has signed into. Servers
 * without a Remote Access slot are listed and disabled rather than hidden: the
 * user owns them, and the fix is a setting on the server itself.
 */
function ServerPicker({ servers, lang, onSelect }: ServerPickerProps) {
  return (
    <div className="cloud-gate-picker">
      <p className="cloud-gate-message-title">{i18n['cloud-gate.picker.title'][lang]}</p>
      <p className="cloud-gate-message-body">{i18n['cloud-gate.picker.subtitle'][lang]}</p>

      <ul className="cloud-gate-server-list">
        {servers.map((server) => (
          <li key={server.instanceId}>
            <button
              type="button"
              className={clsx('cloud-gate-server', !server.connectable && 'unavailable')}
              disabled={!server.connectable}
              data-testid="cloud-gate-server"
              data-connectable={server.connectable}
              onClick={() => onSelect(server)}
            >
              <Icon fa={server.connectable ? 'fas fa-server' : 'fas fa-plug'} hoverType={null} />
              <span className="cloud-gate-server-text">
                <span className="cloud-gate-server-name">{server.name}</span>
                <span className="cloud-gate-server-meta">
                  {server.connectable
                    ? formatLastSeen(server.lastSeen, lang)
                    : i18n['cloud-gate.picker.remote-access-off'][lang]}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>

    </div>
  )
}

export default ServerPicker
