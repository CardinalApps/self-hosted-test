import { useEffect, useState } from 'react'

import type { QueueItem } from '../../../../store/slices/music'
import { useGetQueueItemsQuery, useMoveQueueItemMutation } from '../../../../store/apis/playbackQueues'

// How much of the queue we mount as reorderable rows. A True Shuffle queue runs to
// 200+ items, and the whole forward window arrives in one cheap request, so this is
// generous. The per-row cost (a track lookup, the full row) is windowed separately, so
// what this really bounds is the number of empty row shells, not the work.
export const QUEUE_WINDOW = 500

/**
 * The playback queue, as the user thinks of it: everything that comes after the item playing,
 * which is left out because the player already shows it. The query re-keys on the current item,
 * so when playback moves on the queue refetches from the new position and shifts up by one.
 *
 * Dragging reorders a local copy right away, so a row follows the pointer instead of waiting for
 * the server; a drop persists the move by naming the row the item landed behind.
 */
export const useQueueReorder = ({ queueId, currentQueueItemId }: { queueId?: string, currentQueueItemId?: string }) => {
  const [moveQueueItem] = useMoveQueueItemMutation()

  const { data } = useGetQueueItemsQuery({
    queueId: queueId as string,
    leading: QUEUE_WINDOW,
    currentQueueItemId,
    includeCurrentItemInReturn: false,
  }, {
    skip: !queueId || !currentQueueItemId,
  })
  // Read straight off the cached tuple; a fallback literal here would be a fresh
  // array on every render, and the effect below would loop forever
  const serverItems = data?.[0]

  const [items, setItems] = useState<QueueItem[]>([])

  // Grabbing a row is a press-and-move over its own text, which the browser also reads as a
  // text selection, so a view switches selection off for exactly as long as a drag is live.
  const [isDragging, setIsDragging] = useState(false)

  useEffect(() => {
    setItems(serverItems ?? [])
  }, [serverItems])

  const onDragStart = () => setIsDragging(true)

  /**
   * The first row's predecessor is the item playing, which is what keeps a dragged item from
   * landing behind the playhead.
   */
  const onDragEnd = (item: QueueItem) => {
    setIsDragging(false)

    const predecessorOf = (list: QueueItem[]) => {
      const index = list.findIndex((candidate) => candidate.queueItemId === item.queueItemId)
      if (index === -1) {
        return undefined
      }
      return index === 0 ? currentQueueItemId : list[index - 1].queueItemId
    }

    const afterQueueItemId = predecessorOf(items)

    // A drag that ended where it started is not a move
    if (!queueId || !afterQueueItemId || afterQueueItemId === predecessorOf(serverItems ?? [])) {
      return
    }

    moveQueueItem({ queueId, queueItemId: item.queueItemId, afterQueueItemId })
  }

  // The same move from the keyboard: one place up or down, persisted at once.
  const moveBy = (item: QueueItem, delta: -1 | 1) => {
    const from = items.findIndex((candidate) => candidate.queueItemId === item.queueItemId)
    const to = from + delta
    if (!queueId || from === -1 || to < 0 || to >= items.length) {
      return
    }
    const moved = [...items]
    moved.splice(from, 1)
    moved.splice(to, 0, item)
    setItems(moved)

    const afterQueueItemId = to === 0 ? currentQueueItemId : moved[to - 1].queueItemId
    if (afterQueueItemId) {
      moveQueueItem({ queueId, queueItemId: item.queueItemId, afterQueueItemId })
    }
  }

  return { items, setItems, isDragging, onDragStart, onDragEnd, moveBy }
}
