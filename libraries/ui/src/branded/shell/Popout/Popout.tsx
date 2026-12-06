import { useMemo, useState, useSyncExternalStore } from 'react'
import type { HTMLAttributes, ReactNode, RefObject } from 'react'
import { Popover } from '@base-ui/react/popover'
import { Button } from '@cardinalapps/branding/button'
import { Icon, XIcon } from '@cardinalapps/branding/icon'

import { useStrings } from '../../../hooks/useStrings'
import { anchorOf } from '../../forms/OptionsSheet/OptionsSheet'
import type { Anchor } from '../../forms/OptionsSheet'

import strings from './i18n'

export type PopoutProps = Omit<HTMLAttributes<HTMLDivElement>, 'title'> & {
  open: boolean,
  onClose: () => void,
  title: string,
  // A line under the title, such as what the popout is about.
  subtitle?: string,
  anchor?: Anchor,
  // Where focus starts; the close button when unset.
  initialFocus?: RefObject<HTMLElement | null>,
  children: ReactNode,
}

const PHONE = '(width < 48rem)'

const subscribePhone = (change: () => void) => {
  const query = typeof window !== 'undefined' ? window.matchMedia?.(PHONE) : undefined
  query?.addEventListener('change', change)

  return () => query?.removeEventListener('change', change)
}

const isPhone = () => typeof window !== 'undefined' && !!window.matchMedia?.(PHONE).matches

const spaceS = () => {
  if (typeof document === 'undefined') {
    return 0
  }

  return Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--cb-space-s')) || 0
}

/*
  A large popout for a task bigger than a menu, such as choosing from a grid of images: anchored
  under the control that opened it and as wide as the page allows up to a reading width, or, on a
  phone, risen from the bottom edge at full width, as OptionsSheet's popout does. Its body scrolls
  under a fixed title. Tab stays inside it; Esc, a press outside or Close closes it, and focus goes
  back to the control.
*/
export const Popout = ({ open, onClose, title, subtitle, anchor, initialFocus, children, className, ...rest }: PopoutProps) => {
  const t = useStrings(strings)
  const phone = useSyncExternalStore(subscribePhone, isPhone, () => false)
  const element = anchorOf(anchor)
  const edge = phone || !element
  const [gap] = useState(spaceS)
  const returnTo = useMemo(() => ({ current: element instanceof HTMLElement ? element : null }), [element])

  const bottomEdge = useMemo(() => ({
    getBoundingClientRect: () => DOMRect.fromRect({ x: gap, y: window.innerHeight, width: window.innerWidth - 2 * gap, height: 0 }),
  }), [gap])

  return (
    <Popover.Root
      open={open}
      modal="trap-focus"
      onOpenChange={(next, details) => {
        if (next) {
          return
        }

        // Pressing the control that opened it is the control's to answer.
        const event = details.event as Event & { relatedTarget?: EventTarget | null }
        const target = details.reason === 'focus-out' ? event?.relatedTarget : event?.target
        if ((details.reason === 'outside-press' || details.reason === 'focus-out') && element && target instanceof Node && element.contains(target)) {
          details.cancel()
          return
        }

        onClose()
      }}
    >
      <Popover.Portal>
        {phone && (
          <Popover.Backdrop className="fixed inset-0 hidden bg-scrim transition-opacity duration-fast ease-standard haus:block starting:opacity-0 data-starting-style:opacity-0 data-ending-style:opacity-0 motion-reduce:transition-none" />
        )}
        <Popover.Positioner
          anchor={edge ? bottomEdge : element}
          side={edge ? 'top' : 'bottom'}
          align={edge ? 'center' : 'start'}
          sideOffset={gap}
          collisionPadding={gap}
          className="z-(--layer-popup,20) outline-none"
        >
          <Popover.Popup
            initialFocus={initialFocus ?? true}
            finalFocus={returnTo.current ? returnTo : true}
            data-slot="popout"
            data-phone={phone ? '' : undefined}
            {...rest}
            className={[
              'flex flex-col overflow-hidden rounded-card border-solid border-(length:--cb-rule-row) border-rule bg-surface-raised text-text [box-shadow:var(--cb-depth-rest-m)] outline-none',
              'origin-(--transform-origin) transition-[opacity,scale] duration-fast ease-standard',
              'starting:scale-96 starting:opacity-0 data-starting-style:scale-96 data-starting-style:opacity-0 data-ending-style:scale-96 data-ending-style:opacity-0 motion-reduce:transition-none',
              edge
                ? 'max-h-[min(85dvh,var(--available-height))] w-(--anchor-width)'
                : 'max-h-[min(44rem,var(--available-height))] w-[min(46rem,var(--available-width))]',
              className ?? '',
            ].join(' ')}
          >
            <div className="flex shrink-0 items-start gap-xs px-s pt-s pb-xs">
              <div className="flex min-w-0 flex-1 flex-col">
                <Popover.Title className="m-0 type-body font-semibold text-text">{title}</Popover.Title>
                {subtitle && <Popover.Description className="m-0 truncate type-body-s text-text-soft">{subtitle}</Popover.Description>}
              </div>
              <Popover.Close
                render={<Button intent="ghost" size="sm" aria-label={t('popout.close')} className="-me-xs -mt-2xs" />}
                data-testid="popout-close"
              >
                <Icon icon={XIcon} />
              </Popover.Close>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-s pb-s">{children}</div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}
