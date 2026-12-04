import { useEffect, useRef } from 'react'
import { Button } from '@cardinalapps/branding/button'
import { ArrowLeftIcon, Icon } from '@cardinalapps/branding/icon'

import { useStrings } from '../../../hooks/useStrings'
import { sansTitle } from '../../shell/Layout'

import strings from './i18n'

export type PlayerErrorProps = {
  // "Lost the connection to the Media Server"
  title: string,
  // "Couldn't reach demo.example.com. Check the network, then try again." Line breaks are kept.
  body: string,
  // Left out where trying again can't help.
  onRetry?: () => void,
  onClose: () => void,
}

/*
  The player's error screen, as the TV draws it: on the dim ground rather than a frozen frame, an
  amber rule, the title, the reason, and Retry, which has focus (Close does, where there's no Retry). Close (Esc, Back) leaves.
*/
export const PlayerError = ({ title, body, onRetry, onClose }: PlayerErrorProps) => {
  const t = useStrings(strings)
  const retry = useRef<HTMLButtonElement>(null)
  const close = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    (retry.current ?? close.current)?.focus()
  }, [])

  return (
    <div data-testid="player-error" role="alert" className="absolute inset-0 isolate flex flex-col bg-linear-to-b from-ground to-ground-low">
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_70%_60%_at_85%_0%,color-mix(in_oklab,var(--cb-color-glow)_12%,transparent),transparent_70%)]" />
      <div className="flex px-s pt-s md:px-l md:pt-m">
        <Button ref={close} intent="ghost" size="sm" aria-label={t('player-error.close')} title={t('player-error.close')} onClick={onClose} data-testid="player-close" className="p-xs type-title">
          <Icon icon={ArrowLeftIcon} className="rtl:-scale-x-100" />
        </Button>
      </div>
      <div className="flex flex-1 flex-col justify-center px-m pb-xl md:px-xl">
        <div className="flex max-w-[56rem] flex-col items-start gap-s">
          <span aria-hidden="true" className="h-2xs w-xl rounded-progress bg-glow" />
          <h2 className="m-0 font-display type-display-m text-text">{title}</h2>
          {body && <p className={`m-0 whitespace-pre-line text-text-body ${sansTitle}`}>{body}</p>}
          {onRetry && (
            <Button ref={retry} intent="primary" size="lg" onClick={onRetry} data-testid="player-error-retry" className="mt-s">
              {t('player-error.retry')}
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
