import { useRef } from 'react'
import { useSelector } from 'react-redux'
import { Reorder } from 'framer-motion'
import clsx from 'clsx'

import QueueTrack from './QueueTrack'

import { settingsSelectors } from '../../../store/slices/settings'

import { usePlaybackSidebar } from './context'
import { useQueueReorder } from './hooks/useQueueReorder'
import { useActiveRows } from './hooks/useActiveRows'

import i18n from './i18n'

import './PlaybackQueue.css'

// Every row is pinned to this height, which lets the visible range come from the scroll offset
// alone. It must match the row height in PlaybackQueue.css exactly, or the range drifts.
const ROW_HEIGHT = 64

type PlaybackQueueProps = {
  className?: string,
  playerId: string,
  queueId: string,
  currentQueueItemId: string,
}

/**
 * The playback queue, as the user thinks of it: everything that comes after the
 * track showing in the player. The current track is deliberately left out, because
 * the player above is already showing it.
 *
 * The list re-keys on the current queue item, so when playback moves on, the query
 * refetches from the new position and the queue shifts up by one on its own.
 */
const PlaybackQueue = ({
  className,
  playerId,
  queueId,
  currentQueueItemId,
}: PlaybackQueueProps) => {
  const { lang } = useSelector(settingsSelectors.current)
  const { items, setItems, isDragging, onDragStart, onDragEnd } = useQueueReorder({ queueId, currentQueueItemId })

  // The whole sidebar scrolls, not the list, so only the rows near its viewport load their track
  const { scrollRef } = usePlaybackSidebar()
  const listRef = useRef<HTMLOListElement>(null)
  const isActive = useActiveRows(scrollRef, listRef, items.length, { rowHeight: ROW_HEIGHT })

  // An empty queue shows nothing at all — the player above speaks for itself
  if (!items.length) {
    return null
  }

  return (
    <div className={clsx(className, 'playback-queue')}>
      <h3 className="playback-queue-title">{i18n['playback-sidebar.queue-title'][lang]}</h3>
      <Reorder.Group
        ref={listRef}
        as="ol"
        axis="y"
        className={clsx('queue-list', isDragging && 'is-dragging')}
        values={items}
        onReorder={setItems}
      >
        {items.map((item, index) => (
          <QueueTrack
            key={item.queueItemId}
            item={item}
            playerId={playerId}
            lang={lang as string}
            active={isActive(index)}
            onDragStart={onDragStart}
            onDragEnd={onDragEnd}
          />
        ))}
      </Reorder.Group>
    </div>
  )
}

export default PlaybackQueue
