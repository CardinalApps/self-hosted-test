import type { ReactNode } from 'react'
import { Avatar, type AvatarKind } from '@cardinalapps/branding/avatar'
import { Badge } from '@cardinalapps/branding/badge'
import { CaretRightIcon, Icon } from '@cardinalapps/branding/icon'
import { Spinner } from '@cardinalapps/branding/spinner'

export type IdentityButtonProps = {
  // Who it is: drawn as an avatar beside the title. `kind` picks the Cardinal or Guest avatar.
  avatar: { name?: string, kind?: AvatarKind },
  title: string,
  detail?: string,
  // Why the last try with this one failed, in a quiet line under the title.
  problem?: string,
  badge?: string,
  // Signing in as this one: the button is held, and says so.
  busy?: string,
  disabled?: boolean,
  onClick: () => void,
  'data-testid'?: string,
  // Drawn in place of the avatar, for a choice that is not a person (a typed username and password).
  // Its em is the avatar's, so a glyph two ems across matches it.
  glyph?: ReactNode,
  // Large where the rows are a page's only content; the narrow Who's watching sheet keeps the default.
  avatarSize?: 'md' | 'lg',
}

// The type step each avatar size is two ems of, for a glyph drawn in its place.
const glyphStep = {
  md: 'text-(length:--cb-type-body-font-size)',
  lg: 'text-(length:--cb-type-heading-font-size)',
}

const focusRing = 'outline-none focus-visible:outline-solid focus-visible:outline-(length:--cb-interaction-focus-width) focus-visible:outline-offset-(length:--cb-interaction-focus-offset) focus-visible:outline-(color:--cb-interaction-focus-outline)'

/**
 * One way to sign in, as a wide button: an avatar, who it is and what it is, and an arrow onward.
 * Used for each person in Who's watching, and for each way in on the self-hosted login.
 */
export const IdentityButton = ({ avatar, title, detail, problem, badge, busy, disabled, onClick, glyph, avatarSize = 'md', ...props }: IdentityButtonProps) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled || Boolean(busy)}
    aria-busy={busy ? true : undefined}
    data-testid={props['data-testid']}
    className={`flex w-full cursor-pointer items-center gap-s rounded-card border-(length:--cb-rule-row) border-solid border-rule bg-transparent p-s text-start text-text-body transition-(--cb-motion-properties) duration-fast ease-standard hover:bg-(--cb-interaction-hover-background) active:bg-(--cb-interaction-active-background) active:[translate:var(--cb-interaction-active-translate)] disabled:cursor-default disabled:hover:bg-transparent ${focusRing}`}
  >
    {glyph
      ? <span className={`inline-grid shrink-0 ${glyphStep[avatarSize]}`}>{glyph}</span>
      : <Avatar name={avatar.name} kind={avatar.kind} size={avatarSize} label={null} />}
    <span className="flex min-w-0 flex-1 flex-col gap-2xs">
      <span className="flex min-w-0 flex-wrap items-center gap-xs">
        <span className="min-w-0 wrap-break-word type-body text-text">{title}</span>
        {badge && <Badge tone="label" className="max-w-full whitespace-normal">{badge}</Badge>}
      </span>
      {busy
        ? (
          <span className="min-w-0 truncate type-body-s text-text-soft">
            <span className="inline-flex items-center gap-2xs text-status-busy"><Spinner label={null} />{busy}</span>
          </span>
        )
        : problem
          ? <span className="min-w-0 wrap-break-word type-body-s text-status-bad" data-testid={props['data-testid'] && `${props['data-testid']}-problem`}>{problem}</span>
          : detail && <span className="min-w-0 truncate type-body-s text-text-soft">{detail}</span>}
    </span>
    <Icon icon={CaretRightIcon} className="shrink-0 text-text-soft" />
  </button>
)
