import { Fragment, memo, useState } from 'react'
import type { Ref } from 'react'
import { Button } from '@cardinalapps/branding/button'
import { Icon, CheckIcon, DotsThreeIcon } from '@cardinalapps/branding/icon'
import { Skeleton } from '@cardinalapps/branding/skeleton'
import { TitleCard } from '@cardinalapps/ui/media/PosterCard'
import { WatchProgress } from '@cardinalapps/ui/media/WatchProgress'
import { focusRing, shadeBottom } from '@cardinalapps/ui/shell/Layout'

import { FACT_SEPARATOR } from './historyItem'
import type { HistoryItem } from './historyItem'

const thumb = 'w-[6.5rem] md:w-[10rem] 2xl:w-[12rem]'

type HistoryRowProps = {
  item: HistoryItem,
  title: string,
  facts: string,
  watchedLabel: string,
  optionsLabel: string,
  onPlay: (item: HistoryItem) => void,
  onOptions: (item: HistoryItem) => void,
  onFocus: (item: HistoryItem) => void,
}

// The thumbnail: each art in turn until one loads, and a Title Card in the title's colours until then.
const Thumbnail = ({ item, title, watchedLabel }: { item: HistoryItem, title: string, watchedLabel: string }) => {
  const [index, setIndex] = useState(0)
  const [loaded, setLoaded] = useState(false)
  const art = item.art[index]
  const showProgress = !item.watched && item.progress > 0 && item.progress < 1

  return (
    <span className={`@container relative block shrink-0 overflow-hidden rounded-thumbnail bg-ground-low aspect-media-wide ${thumb}`}>
      {!loaded && <TitleCard title={item.placeholder || title} shape="landscape" paletteKey={title} />}
      {art && (
        <img
          key={art.url}
          src={art.url}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          onLoad={() => setLoaded(true)}
          onError={() => { setLoaded(false); setIndex((at) => at + 1) }}
          className={`absolute inset-0 size-full ${art.letterbox ? 'object-contain' : 'object-cover'} ${loaded ? 'opacity-100' : 'opacity-0'}`}
        />
      )}
      <span aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-thumbnail border-solid border-(length:--cb-rule-row) border-rule" />
      {showProgress && (
        <>
          <span aria-hidden="true" className={`absolute inset-x-0 bottom-0 h-[30%] ${shadeBottom}`} />
          <span className="absolute inset-x-[6cqi] bottom-[6cqi]"><WatchProgress value={item.progress} /></span>
        </>
      )}
      {item.watched && (
        <span className="absolute top-[4cqi] right-[4cqi] flex size-[15cqi] items-center justify-center rounded-circle bg-primary text-[9cqi] text-on-accent shadow-raised-s">
          <Icon icon={CheckIcon} label={watchedLabel} />
        </span>
      )}
    </span>
  )
}

/*
  One viewing: the thumbnail, `Show · S1E2 · Title` and when it was watched and how far. The row
  plays it; the button at its end opens its options, as the TV's Menu key on a row. Rows don't grow
  on hover or focus.
*/
export const HistoryRow = memo(({ item, title, facts, watchedLabel, optionsLabel, onPlay, onOptions, onFocus }: HistoryRowProps) => (
  <li data-testid="history-row" data-entry-id={item.id} data-kind={item.kind} className="relative list-none" onFocus={() => onFocus(item)}>
    <button
      type="button"
      data-testid="history-row-play"
      onClick={() => onPlay(item)}
      className={`flex w-full cursor-pointer items-center gap-s rounded-panel border-solid border-(length:--cb-rule-row) border-rule bg-glass p-xs pe-[3.5rem] text-start transition-colors duration-fast ease-standard hover:bg-surface-hover motion-reduce:transition-none md:gap-m md:pe-[4.5rem] ${focusRing}`}
    >
      <Thumbnail item={item} title={title} watchedLabel={watchedLabel} />
      <span className="flex min-w-0 flex-col gap-2xs">
        <span className="line-clamp-2 font-text type-body font-semibold text-text md:line-clamp-1 md:text-(length:--cb-type-title-font-size) md:leading-[1.25]">{title}</span>
        <span className="type-body-s text-text-soft md:truncate md:type-body md:whitespace-pre">
          {facts.split(FACT_SEPARATOR).map((fact, index) => (
            <Fragment key={index}>
              {index > 0 && FACT_SEPARATOR}
              <span className="whitespace-nowrap">{fact}</span>
            </Fragment>
          ))}
        </span>
      </span>
    </button>
    <Button
      intent="ghost"
      size="sm"
      data-testid="history-row-options"
      aria-label={optionsLabel}
      onClick={() => onOptions(item)}
      className="absolute end-xs top-1/2 -translate-y-1/2 md:end-s"
    >
      <Icon icon={DotsThreeIcon} className="text-[1.5em]" />
    </Button>
  </li>
))

HistoryRow.displayName = 'HistoryRow'

// A row's place while its page loads.
export const HistoryRowSkeleton = ({ ref }: { ref?: Ref<HTMLLIElement> }) => (
  <li ref={ref} aria-hidden="true" className="flex list-none items-center gap-s rounded-panel border-solid border-(length:--cb-rule-row) border-rule bg-glass p-xs md:gap-m">
    <Skeleton className={`block shrink-0 rounded-thumbnail aspect-media-wide ${thumb}`} />
    <span className="flex min-w-0 flex-1 flex-col gap-xs">
      <Skeleton className="block h-[1em] w-1/2 font-text text-(length:--cb-type-title-font-size)" />
      <Skeleton className="block h-[1em] w-1/4 type-body" />
    </span>
  </li>
)
