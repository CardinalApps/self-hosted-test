import type { ReactNode } from 'react'

import Icon from '../../typography/Icon'
import Loading from '../../layout/Loading'

type GateMessageProps = {
  fa?: string,
  loading?: boolean,
  title?: string,
  body?: string,
  // Trusted i18n markup only — never a string that {server} (a user-set name) was substituted into.
  bodyHtml?: string,
  tone?: 'neutral' | 'warning' | 'danger',
  actions?: ReactNode,
}

/**
 * One thing to read and, at most, a couple of things to do about it. Every
 * CloudGate state that is not the picker is one of these.
 */
function GateMessage({ fa, loading, title, body, bodyHtml, tone = 'neutral', actions }: GateMessageProps) {
  return (
    <div className="cloud-gate-message" data-tone={tone} data-testid="cloud-gate-message">
      {loading
        ? <Loading size="m" />
        : !!fa && <Icon fa={fa} className="cloud-gate-message-icon" />}
      {!!title && <p className="cloud-gate-message-title">{title}</p>}
      {!!body && <p className="cloud-gate-message-body">{body}</p>}
      {!!bodyHtml && <p className="cloud-gate-message-body" dangerouslySetInnerHTML={{ __html: bodyHtml }} />}
      {!!actions && <div className="cloud-gate-footer">{actions}</div>}
    </div>
  )
}

export default GateMessage
