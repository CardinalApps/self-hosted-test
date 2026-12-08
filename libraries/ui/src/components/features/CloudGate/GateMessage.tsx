import type { ReactNode } from 'react'

type GateMessageProps = {
  title?: string,
  body?: string,
  // Trusted i18n markup only — never a string that {server} (a user-set name) was substituted into.
  bodyHtml?: string,
  tone?: 'neutral' | 'warning' | 'danger',
  actions?: ReactNode,
}

/**
 * What went wrong inside the step it went wrong on, and what to do about it.
 * Sits in a wizard step's content, so it is left-aligned and quiet enough to
 * belong to the row it hangs off rather than taking the screen over.
 */
function GateMessage({ title, body, bodyHtml, tone = 'neutral', actions }: GateMessageProps) {
  return (
    <div className="cloud-gate-message" data-tone={tone} data-testid="cloud-gate-message">
      {!!title && <p className="cloud-gate-message-title">{title}</p>}
      {!!body && <p className="cloud-gate-message-body">{body}</p>}
      {!!bodyHtml && <p className="cloud-gate-message-body" dangerouslySetInnerHTML={{ __html: bodyHtml }} />}
      {!!actions && <div className="cloud-gate-footer">{actions}</div>}
    </div>
  )
}

export default GateMessage
