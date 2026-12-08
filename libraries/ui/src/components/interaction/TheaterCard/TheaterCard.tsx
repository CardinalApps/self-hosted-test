import { useEffect, useId, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import clsx from 'clsx'

import Icon from '../../typography/Icon'
import { useStrings } from '../../../hooks/useStrings'

import i18n from './i18n'

import './TheaterCard.css'

type TheaterCardProps = {
  className?: string,
  // Frames that take turns filling the screen, e.g. stills from whatever the theater is watching
  previews?: string[],
  title?: string,
  subtitle?: string,
  // The card with nothing playing, which only says how a theater starts
  empty?: boolean,
  emptyLabel?: string,
  // Milliseconds each preview stays before the next fades in
  interval?: number,
  // What the engulfed theater shows until theaters exist
  children?: ReactNode,
}

const SCREEN_RADIUS = 10

/*
  A theater as it appears from outside: a glass-framed screen floating over the page. Opening it engulfs the
  viewport from the card's own position, in a layer above the app rather than a route, and leaving shrinks it
  back into the card.
*/
const TheaterCard = ({
  className,
  previews = [],
  title,
  subtitle,
  empty = false,
  emptyLabel,
  interval = 3500,
  children,
}: TheaterCardProps) => {
  const t = useStrings(i18n)
  const layoutId = useId()
  const reduceMotion = useReducedMotion()
  const cardRef = useRef<HTMLDivElement>(null)
  const [previewIndex, setPreviewIndex] = useState(0)
  const [open, setOpen] = useState(false)
  const [layerHost, setLayerHost] = useState<HTMLElement | null>(null)

  // Cycle the previews, starting each card at its own moment so a row of them never changes in step
  useEffect(() => {
    if (empty || reduceMotion || previews.length < 2) {
      return
    }

    let timer: ReturnType<typeof setInterval>
    const start = setTimeout(() => {
      setPreviewIndex((index) => (index + 1) % previews.length)
      timer = setInterval(() => setPreviewIndex((index) => (index + 1) % previews.length), interval)
    }, interval * (0.5 + Math.random()))

    return () => {
      clearTimeout(start)
      clearInterval(timer)
    }
  }, [empty, reduceMotion, previews.length, interval])

  // The engulfed theater lives in the app's own element so that it sits above every page, themed
  useEffect(() => {
    const card = cardRef.current
    setLayerHost(card?.closest<HTMLElement>('.app-base') ?? card?.closest<HTMLElement>('[data-theme]') ?? document.body)
  }, [])

  // Esc leaves the theater, the same as the close button
  useEffect(() => {
    if (!open) {
      return
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open])

  const preview = previews[previewIndex % Math.max(previews.length, 1)]

  // Renders the frames with the current one fading in over the last
  const renderScreen = () => (
    <div className="theater-card-screen">
      <AnimatePresence initial={false}>
        {!!preview && (
          <motion.img
            key={preview}
            className="theater-card-preview"
            src={preview}
            alt=""
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.2, ease: 'easeInOut' }}
          />
        )}
      </AnimatePresence>
    </div>
  )

  if (empty) {
    return (
      <div className={clsx('theater-card', 'empty', className)} ref={cardRef} data-testid="theater-card-empty">
        <div className="theater-card-frame glass">
          <div className="theater-card-screen">
            <Icon fa="fas fa-plus" hoverType={null} />
            <p className="theater-card-empty-label">{emptyLabel ?? t('empty.label')}</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className={clsx('theater-card', className)} ref={cardRef} data-testid="theater-card">
      {open
        ? <div className="theater-card-frame theater-card-placeholder"><div className="theater-card-screen" /></div>
        : (
          <motion.button
            type="button"
            className="theater-card-frame glass"
            layoutId={layoutId}
            style={{ borderRadius: SCREEN_RADIUS + 6 }}
            aria-label={title ? `${t('open')}: ${title}` : t('open')}
            onClick={() => setOpen(true)}
          >
            {renderScreen()}
            {(!!title || !!subtitle) && (
              <span className="theater-card-caption">
                {!!title && <span className="theater-card-title">{title}</span>}
                {!!subtitle && <span className="theater-card-subtitle">{subtitle}</span>}
              </span>
            )}
          </motion.button>
        )
      }
      {!!layerHost && createPortal(
        <AnimatePresence>
          {open && (
            <motion.div
              className="theater-layer"
              data-testid="theater-layer"
              layoutId={layoutId}
              style={{ borderRadius: 0 }}
              transition={{ type: 'spring', stiffness: 260, damping: 32 }}
            >
              {renderScreen()}
              <div className="theater-layer-content">
                {children ?? (
                  <>
                    {!!title && <p className="theater-layer-title">{title}</p>}
                    <p className="theater-layer-placeholder">{t('placeholder')}</p>
                  </>
                )}
              </div>
              <button
                type="button"
                className="theater-layer-close"
                aria-label={t('close')}
                data-testid="theater-layer-close"
                onClick={() => setOpen(false)}
              >
                <Icon fa="fas fa-compress-alt" hoverType={null} />
              </button>
            </motion.div>
          )}
        </AnimatePresence>,
        layerHost,
      )}
    </div>
  )
}

export default TheaterCard
