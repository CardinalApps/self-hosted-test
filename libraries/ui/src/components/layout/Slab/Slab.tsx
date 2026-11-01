import { forwardRef } from 'react'
import type { ComponentPropsWithoutRef, CSSProperties, ElementType, ForwardedRef, ReactElement, ReactNode, Ref } from 'react'
import clsx from 'clsx'

import { extrude } from '../../../lib/brand/extrude'

import './Slab.css'

type SlabOwnProps<T extends ElementType> = {
  // Element or component to render, e.g. 'a', 'button', 'section' or a router's Link. Defaults to 'a' with an href.
  as?: T,
  href?: string,
  // Shadow depth in pixels.
  depth?: number,
  // Shadow depth at 768px wide and below. Defaults to depth.
  mobileDepth?: number,
  // Presses into the shadow on hover and focus. Defaults to true for links, buttons and anything clickable.
  interactive?: boolean,
  // How far an interactive slab travels into its shadow, in pixels. The shadow shrinks by the same amount.
  press?: number,
  className?: string,
  style?: CSSProperties,
  children?: ReactNode,
}

export type SlabProps<T extends ElementType = 'div'> = SlabOwnProps<T> & Omit<ComponentPropsWithoutRef<T>, keyof SlabOwnProps<T>>

const defaultPress = (depth: number) => Math.max(1, Math.round(depth * 0.4))

// A brand card: cream face on a stepped hard shadow
function SlabInner(
  {
    as,
    href,
    depth = 10,
    mobileDepth,
    interactive,
    press,
    className,
    style,
    children,
    ...rest
  }: SlabProps<ElementType>,
  ref: ForwardedRef<Element>,
) {
  const Tag: ElementType = as ?? (href ? 'a' : 'div')
  const isInteractive = interactive ?? Boolean(href || rest.onClick || Tag === 'a' || Tag === 'button')
  const pressBy = press ?? defaultPress(depth)

  const shadowVars = {
    '--slab-extrude': extrude(depth),
    '--slab-extrude-mobile': extrude(mobileDepth ?? depth),
    ...(isInteractive ? {
      '--slab-extrude-pressed': extrude(depth - pressBy),
      '--slab-press': `${pressBy}px`,
    } : {}),
  } as CSSProperties

  return (
    <Tag
      ref={ref}
      href={href}
      {...(Tag === 'button' && !rest.type ? { type: 'button' } : {})}
      {...rest}
      className={clsx('slab', isInteractive && 'slab-interactive', className)}
      style={{ ...shadowVars, ...style }}
    >
      {children}
    </Tag>
  )
}

const Slab = forwardRef(SlabInner) as <T extends ElementType = 'div'>(
  props: SlabProps<T> & { ref?: Ref<Element> },
) => ReactElement | null

export default Slab
