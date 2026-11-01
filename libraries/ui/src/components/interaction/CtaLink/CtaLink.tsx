import { forwardRef } from 'react'
import type { ComponentPropsWithoutRef, ElementType, ForwardedRef, ReactElement, ReactNode, Ref } from 'react'
import clsx from 'clsx'

import './CtaLink.css'

type CtaLinkOwnProps<T extends ElementType> = {
  // Element or component to render. Defaults to 'a' with an href and 'button' without one.
  as?: T,
  href?: string,
  arrow?: boolean,
  className?: string,
  children?: ReactNode,
}

export type CtaLinkProps<T extends ElementType = 'a'> = CtaLinkOwnProps<T> & Omit<ComponentPropsWithoutRef<T>, keyof CtaLinkOwnProps<T>>

// The brand's spaced uppercase call to action, with an arrow that nudges forward on hover
function CtaLinkInner(
  { as, href, arrow = true, className, children, ...rest }: CtaLinkProps<ElementType>,
  ref: ForwardedRef<Element>,
) {
  const Tag: ElementType = as ?? (href ? 'a' : 'button')

  return (
    <Tag
      ref={ref}
      href={href}
      {...(Tag === 'button' && !rest.type ? { type: 'button' } : {})}
      {...rest}
      className={clsx('cta-link', className)}
    >
      {children}
      {arrow && <i className="fas fa-arrow-right" aria-hidden="true" />}
    </Tag>
  )
}

const CtaLink = forwardRef(CtaLinkInner) as <T extends ElementType = 'a'>(
  props: CtaLinkProps<T> & { ref?: Ref<Element> },
) => ReactElement | null

export default CtaLink
