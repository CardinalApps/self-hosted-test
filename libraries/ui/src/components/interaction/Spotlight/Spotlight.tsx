import { useContext, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import type { Variants } from 'framer-motion'
import clsx from 'clsx'

import { RouterContext } from '../../../context/router'

import './Spotlight.css'

type SpotlightProps = {
  className?: string,
  // A card in the page flow, or a hero that fills its parent edge to edge with the image behind everything
  variant?: 'card' | 'hero',
  /** Small label above the title, e.g. "Artist Spotlight". */
  kicker: string,
  /** The day the pick was made, shown beside the kicker. */
  date?: string,
  /** The name of the spotlighted media. */
  title?: string,
  /** Route to the spotlighted media's own page. */
  titleLink?: string,
  /** One friendly sentence explaining why this pick was made. */
  reason?: string,
  /** Hero image URL. */
  image?: string,
  /** Accent color sampled from the hero image. */
  imageColor?: string | null,
  /** A row of short facts about the pick. */
  stats?: ReactNode,
  // A few lines about the media itself, e.g. a film's synopsis
  description?: string,
  // Sits beside the kicker and stays put while the picks change, e.g. prev/next buttons
  controls?: ReactNode,
  // Changing it slides the current pick out and the next one in; 1 moves forward, -1 back
  slideKey?: string,
  slideDirection?: 1 | -1,
  /** Action buttons. */
  actions?: ReactNode,
}

const SLIDE_EASE = [0.65, 0, 0.35, 1] as const

// The image leads: it slides straight through, and everything else is dragged along behind it
const imageVariants: Variants = {
  enter: (direction: number) => ({ x: `${direction * 100}%` }),
  center: { x: '0%', transition: { duration: 0.8, ease: SLIDE_EASE } },
  exit: (direction: number) => ({ x: `${direction * -100}%`, transition: { duration: 0.8, ease: SLIDE_EASE } }),
}

// The text lags the image out and overshoots its mark on the way in, like it's on a rubber band
const bodyVariants: Variants = {
  enter: (direction: number) => ({ x: direction * 160, opacity: 0 }),
  center: {
    x: 0,
    opacity: 1,
    transition: {
      x: { delay: 0.3, type: 'spring', stiffness: 130, damping: 12 },
      opacity: { delay: 0.3, duration: 0.3 },
    },
  },
  exit: (direction: number) => ({
    x: direction * -260,
    opacity: 0,
    transition: { delay: 0.12, duration: 0.45, ease: [0.55, 0, 0.8, 0] },
  }),
}

const fadeVariants: Variants = {
  enter: { opacity: 0 },
  center: { opacity: 1, transition: { duration: 0.4 } },
  exit: { opacity: 0, transition: { duration: 0.4 } },
}

/**
 * The Spotlight hero: one personal pick presented large, with the reason it
 * was picked. Purely presentational; each app decides what to spotlight, why,
 * and what the actions do.
 */
const Spotlight = ({
  className,
  variant = 'card',
  kicker,
  date,
  title,
  titleLink,
  reason,
  image,
  imageColor,
  stats,
  description,
  actions,
  controls,
  slideKey = 'static',
  slideDirection = 1,
}: SpotlightProps) => {
  const { Link } = useContext(RouterContext)
  const reduceMotion = useReducedMotion()

  const heading = titleLink && Link
    ? <Link className="spotlight-title" to={titleLink}>{title}</Link>
    : <span className="spotlight-title">{title}</span>

  return (
    <div className={clsx('spotlight', variant, image && 'has-image', className)}>
      <AnimatePresence initial={false} custom={slideDirection}>
        {!!image && (
          <motion.div
            key={`image-${slideKey}`}
            className="spotlight-image"
            style={{ backgroundImage: `url('${image}')` }}
            custom={slideDirection}
            variants={reduceMotion ? fadeVariants : imageVariants}
            initial="enter"
            animate="center"
            exit="exit"
          />
        )}
      </AnimatePresence>
      <div className="spotlight-scrim" />
      {!!imageColor && (
        <div className="spotlight-tint" style={{ backgroundColor: imageColor }} />
      )}
      <div className="spotlight-content">
        <div className="spotlight-top">
          <div className="spotlight-kicker-row">
            <p className="spotlight-kicker">
              {kicker}
              {!!date && <span className="spotlight-kicker-date"> - {date}</span>}
            </p>
            {!!controls && <div className="spotlight-controls">{controls}</div>}
          </div>
          {!!reason && <p className="spotlight-reason">{reason}</p>}
        </div>
        <div className="spotlight-slides">
          <AnimatePresence initial={false} custom={slideDirection}>
            <motion.div
              key={`body-${slideKey}`}
              className="spotlight-bottom"
              custom={slideDirection}
              variants={reduceMotion ? fadeVariants : bodyVariants}
              initial="enter"
              animate="center"
              exit="exit"
            >
              {heading}
              <div className="spotlight-bottom-row">
                {!!stats && <div className="spotlight-stats">{stats}</div>}
                {!!actions && <div className="spotlight-actions">{actions}</div>}
                {!!description && <p className="spotlight-description">{description}</p>}
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  )
}

export default Spotlight
