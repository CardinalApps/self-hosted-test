import clsx from 'clsx'

import Button from '@cardinalapps/ui/src/components/interaction/Button'
import { DynamicQueueType, QueueSeedMediaType } from '@cardinalapps/ui/src/store/apis/playbackQueues'

import { useDynamicQueueAction } from '../../hooks/useDynamicQueueAction'

type DynamicQueueActionButtonProps = {
  seedMediaType?: QueueSeedMediaType,
  seedMediaId?: string,
  dynamicQueueType: DynamicQueueType,
  /** Distinguishes this button's party animation from others of the same dynamicQueueType, e.g. two buttons that can both resolve to "house_mix". Defaults to dynamicQueueType. */
  buttonId?: string,
  icon: string,
  label: string,
  /** Renders the label as a heading, for buttons that title a section of the page. */
  labelAs?: 'h2' | 'h3' | 'h4' | 'h5' | 'h6',
  disabled?: boolean,
}

/**
 * An action button that starts a dynamic queue, optionally seeded by one
 * release or artist. Every press starts a brand new queue on the server; the
 * server keeps it topped up with fitting tracks from there on.
 */
function DynamicQueueActionButton({
  seedMediaType,
  seedMediaId,
  dynamicQueueType,
  buttonId,
  icon,
  label,
  labelAs,
  disabled = false,
}: DynamicQueueActionButtonProps) {
  const { start, claim, isPartyTime, gradient } = useDynamicQueueAction({
    type: dynamicQueueType,
    seedType: seedMediaType,
    seedId: seedMediaId,
    buttonId,
  })

  return (
    <Button
      action
      disabled={disabled}
      partyTime={!!isPartyTime}
      partyRoom={(
        <div
          className={clsx('party-room', isPartyTime)}
          style={
            isPartyTime
              ? { backgroundImage: gradient }
              : undefined
          }
        />
      )}
      icon={icon}
      textAs={labelAs}
      onClick={start}
      onActionButtonClick={claim}
    >
      {label}
    </Button>
  )
}

export default DynamicQueueActionButton
