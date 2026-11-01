import type { ComponentPropsWithoutRef } from 'react'
import clsx from 'clsx'

import './Slab.css'

export type SlabTitleProps = ComponentPropsWithoutRef<'h2'> & {
  as?: 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6' | 'p' | 'span',
}

// The serif heading that opens a slab
const SlabTitle = ({ as: Tag = 'h2', className, ...rest }: SlabTitleProps) => {
  return <Tag className={clsx('slab-title', className)} {...rest} />
}

export default SlabTitle
