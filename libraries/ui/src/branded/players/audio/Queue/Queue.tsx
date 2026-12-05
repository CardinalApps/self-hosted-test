import { useId, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent, RefObject } from 'react'
import { MotionConfig, Reorder, useDragControls } from 'framer-motion'
import { Icon } from '@cardinalapps/branding/icon'

import { useActiveRows } from '../../../../components/features/PlaybackSidebar/hooks/useActiveRows'
import { useQueueReorder } from '../../../../components/features/PlaybackSidebar/hooks/useQueueReorder'
import { useAppDispatch } from '../../../../hooks/useAppDispatch'
import { useStrings } from '../../../../hooks/useStrings'
import { useGetMusicTrackQuery } from '../../../../store/apis/musicTracks'
import { audioActions } from '../../../../store/slices/music'
import type { QueueItem } from '../../../../store/slices/music'
import strings from '../PlaybackSidebar/i18n'
import { GripIcon } from './grip'
import { TRACK_LINE_HEIGHT, TrackLine } from './TrackLine'

type RowProps = {
  item: QueueItem,
  playerId: string,
  active: boolean,
  onDragStart: () => void,
  onDragEnd: (item: QueueItem) => void,
  onMove: (item: QueueItem, delta: -1 | 1) => void,
}

const Row = ({ item, playerId, active, onDragStart, onDragEnd, onMove }: RowProps) => {
  const dispatch = useAppDispatch()
  const dragControls = useDragControls()
  const [dragging, setDragging] = useState(false)
  const { data: track } = useGetMusicTrackQuery({ id: item.mediaId }, { skip: !active })

  // A mouse drags the row from anywhere but its controls; a touch drags it by its handle, so a swipe still scrolls.
  const grab = (event: PointerEvent) => {
    const target = event.target as HTMLElement
    const onHandle = !!target.closest('[data-slot="queue-grip"]')
    if (onHandle || (event.pointerType !== 'touch' && !target.closest('button, a, input'))) {
      dragControls.start(event)
    }
  }

  const moveByKey = (event: KeyboardEvent) => {
    if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
      event.preventDefault()
      onMove(item, event.key === 'ArrowUp' ? -1 : 1)
    }
  }

  return (
    <Reorder.Item
      as="li"
      value={item}
      data-testid="queue-row"
      data-queue-item-id={item.queueItemId}
      dragListener={false}
      dragControls={dragControls}
      onPointerDown={grab}
      onKeyDown={moveByKey}
      onDragStart={() => {
        setDragging(true)
        onDragStart()
      }}
      onDragEnd={() => {
        setDragging(false)
        onDragEnd(item)
      }}
      className={`relative h-[3rem] list-none ${dragging ? 'z-10 bg-surface-hover' : ''}`}
    >
      {active
        ? (
          <TrackLine
            trackId={item.mediaId}
            title={track?.title}
            artist={track?.artists?.map((artist) => artist.name).join(', ')}
            releaseId={track?.release?.id}
            duration={track?.duration as number | undefined}
            // A queued track is already in this player's queue, so playing it moves the playhead there.
            onPlay={() => dispatch(audioActions.playQueueItem({ playerId, queueItem: item, now: Date.now() }))}
            end={(
              <span data-slot="queue-grip" aria-hidden="true" className="hidden size-[2rem] shrink-0 cursor-grab touch-none place-items-center text-text-soft pointer-coarse:grid">
                <Icon icon={GripIcon} />
              </span>
            )}
          />
        )
        : <div aria-hidden="true" className="h-full" />}
    </Reorder.Item>
  )
}

export type QueueProps = {
  playerId: string,
  queueId?: string,
  currentQueueItemId?: string,
  // The element that scrolls the queue (the sidebar's column), for the rows' windowing.
  scrollRef: RefObject<HTMLElement | null>,
}

/**
 * What plays after the track on screen, in order, up to the first 500. A row plays from there when
 * its button is pressed, and moves when dragged (or with Alt and an arrow key from its button); the
 * queue has no other verbs. Every row stays mounted for the drag, and only those near the viewport
 * look their track up. Nothing shows while the queue is empty.
 */
export const Queue = ({ playerId, queueId, currentQueueItemId, scrollRef }: QueueProps) => {
  const t = useStrings(strings)
  const headingId = useId()
  const listRef = useRef<HTMLOListElement>(null)
  const { items, setItems, isDragging, onDragStart, onDragEnd, moveBy } = useQueueReorder({ queueId, currentQueueItemId })
  const isActive = useActiveRows(scrollRef, listRef, items.length, { rowHeight: TRACK_LINE_HEIGHT })

  if (!items.length) {
    return null
  }

  return (
    <section aria-labelledby={headingId} data-testid="playback-queue" className="flex flex-col gap-2xs">
      <h2 id={headingId} className="m-0 px-s type-label text-label">{t('playback-sidebar.queue')}</h2>
      <p className="sr-only">{t('playback-sidebar.move')}</p>
      <MotionConfig reducedMotion="user">
        <Reorder.Group
          ref={listRef}
          as="ol"
          axis="y"
          values={items}
          onReorder={setItems}
          aria-labelledby={headingId}
          className={`m-0 p-0 ${isDragging ? 'cursor-grabbing select-none' : ''}`}
        >
          {items.map((item, index) => (
            <Row
              key={item.queueItemId}
              item={item}
              playerId={playerId}
              active={isActive(index)}
              onDragStart={onDragStart}
              onDragEnd={onDragEnd}
              onMove={moveBy}
            />
          ))}
        </Reorder.Group>
      </MotionConfig>
    </section>
  )
}
