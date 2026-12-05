import { useMemo, useRef, useState } from 'react'
import type { MouseEvent } from 'react'
import { useHref, useNavigate } from 'react-router-dom'
import { Skeleton } from '@cardinalapps/branding/skeleton'

import { useStrings } from '../../../../hooks/useStrings'
import useElementSize from '../../../../hooks/useElementSize'
import { useAppSelector } from '../../../../hooks/useAppSelector'
import { appSelectors } from '../../../../store/slices/app'
import { formatBytes } from '../../../../lib/formatting/number'
import { buildGroupColors, layoutDiskMap } from '../../../../components/interaction/DiskMap/layout'
import type { DiskMapBlock, DiskMapRect } from '../../../../components/interaction/DiskMap/layout'
import { blockShadeSteps, useDiskMapSweep } from '../../../../components/interaction/DiskMap/useDiskMapSweep'
import { ArtworkColor } from '../../ArtworkColor'
import { useReducedMotion } from '../motion'

import strings from '../i18n'

export type { DiskMapBlock }

export type DiskMapProps = {
  blocks: DiskMapBlock[],
  // One colour per group, in order of first appearance; repeats when short. A group without one is grey.
  palette?: string[],
  // Its files are on their way: a faint placeholder map.
  loading?: boolean,
  // Sweeps the blocks in on mount, as a disk scan does. On by default; reduced motion skips it.
  animate?: boolean,
  // Outlines one group and dims the rest, for something hovered outside the map.
  activeGroupId?: string,
  // Where a block opens, by groupId: an app route.
  groupLinks?: Record<string, string>,
  // Artwork for the hover card, by groupId.
  groupImages?: Record<string, string>,
  onBlockClick?: (block: DiskMapBlock) => void,
  // Replaces the summary read to assistive technology.
  label?: string,
  // Sizes the frame. A 2:3 frame the width of its parent by default.
  className?: string,
  'data-testid'?: string,
}

// Below this many pixels a side, a box stops reading as a box.
const MIN_BLOCK_PX = 4
const FRAME_STEP_PX = 10
const DEFAULT_FRAME = { width: 400, height: 600 }

const SHADES = ['brightness-100', 'brightness-[0.91]', 'brightness-[1.07]', 'brightness-[0.96]', 'brightness-[1.03]']

const PLACEHOLDER_BLOCKS: DiskMapBlock[] = Array.from({ length: 30 }, (_, index) => ({
  id: `placeholder-${index}`,
  groupId: 'placeholder',
  bytes: 10 + ((index * 3) % 7),
}))

const percent = (share: number) => `${share * 100}%`

const blockClass = 'absolute box-border border-solid border-0 border-e border-b border-transparent bg-clip-padding'

/*
  An artist's files as a defragmenter draws a disk: one box per file, its area its size, laid out
  in order so that each release is one band of its cover's colour. The frame never grows, so a big
  library means smaller boxes. The map is one picture, read as one sentence; the page lists the
  same releases in reach of a keyboard, so the boxes stay out of the tab order. Hovering a box
  shows its file, and a click opens its release.
*/
export const DiskMap = ({
  blocks, palette = [], loading = false, animate = true, activeGroupId, groupLinks, groupImages, onBlockClick, label, className,
  'data-testid': testId = 'disk-map',
}: DiskMapProps) => {
  const t = useStrings(strings)
  const navigate = useNavigate()
  const kioskMode = useAppSelector(appSelectors.kioskMode)
  const still = useReducedMotion()
  const frame = useRef<HTMLDivElement>(null)
  const { width, height } = useElementSize(frame)
  const [hovered, setHovered] = useState<number | null>(null)
  const sweeping = useDiskMapSweep(animate && !still, blocks)

  const step = (value: number) => Math.round(value / FRAME_STEP_PX) * FRAME_STEP_PX
  const frameWidth = width > 0 ? step(width) : DEFAULT_FRAME.width
  const frameHeight = height > 0 ? step(height) : DEFAULT_FRAME.height
  const placeholder = kioskMode || loading

  const rects = useMemo(
    () => layoutDiskMap(placeholder ? PLACEHOLDER_BLOCKS : blocks, { width: frameWidth, height: frameHeight, minBlockPx: MIN_BLOCK_PX }),
    [placeholder, blocks, frameWidth, frameHeight],
  )
  const groupColors = useMemo(() => buildGroupColors(blocks, palette), [blocks, palette])
  const shades = useMemo(() => blockShadeSteps(blocks), [blocks])
  const totalBytes = useMemo(() => blocks.reduce((sum, block) => sum + Math.max(0, block.bytes || 0), 0), [blocks])

  // The blocks of each group, in one colour wrapper per group.
  const groups = useMemo(() => {
    const byGroup = new Map<string, DiskMapRect[]>()
    for (const rect of rects) {
      const { groupId } = blocks[rect.blockIndex] ?? { groupId: '' }
      byGroup.set(groupId, [...(byGroup.get(groupId) ?? []), rect])
    }
    return [...byGroup.entries()]
  }, [rects, blocks])

  const hoveredBlock = hovered === null ? null : blocks[hovered]
  const hoveredRect = hovered === null ? null : rects.find((rect) => rect.blockIndex === hovered)
  const hoveredLink = hoveredBlock ? groupLinks?.[hoveredBlock.groupId] : undefined
  const href = useHref(hoveredLink ?? '.')
  const frameClass = `relative isolate w-full ${className ?? 'aspect-[2/3]'}`

  if (placeholder) {
    return (
      <div ref={frame} data-slot="disk-map" data-testid={testId} data-state={kioskMode ? 'kiosk' : 'loading'} className={frameClass}>
        <div aria-hidden="true" className="absolute inset-0">
          {rects.map((rect) => (
            <span
              key={rect.blockIndex}
              className={`${blockClass} ${kioskMode ? 'bg-rule' : ''}`}
              // eslint-disable-next-line no-restricted-syntax -- runtime layout geometry, not a token
              style={{ left: percent(rect.x), top: percent(rect.y), width: percent(rect.width), height: percent(rect.height) }}
            >
              {!kioskMode && <Skeleton className="block size-full" />}
            </span>
          ))}
        </div>
        {kioskMode && (
          <p className="absolute inset-x-xs bottom-xs m-0 bg-surface-raised p-xs type-body-s text-text-body">{t('music-kit.disk-map.kiosk')}</p>
        )}
      </div>
    )
  }

  const numGroups = groupColors.size || new Set(blocks.map((block) => block.groupId)).size
  const summary = label ?? t('music-kit.disk-map.summary', { files: blocks.length, groups: numGroups, size: formatBytes(totalBytes) })
  const atBottom = !!hoveredRect && hoveredRect.y + hoveredRect.height / 2 < 0.5

  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (hoveredBlock) {
      onBlockClick?.(hoveredBlock)
    }
    if (!hoveredLink || event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) {
      return
    }
    event.preventDefault()
    navigate(hoveredLink)
  }

  return (
    <div ref={frame} data-slot="disk-map" data-testid={testId} title={rects.length ? summary : undefined} className={frameClass}>
      {!rects.length && <div className="absolute inset-0 border-solid border-(length:--cb-rule-row) border-rule" />}
      <a
        href={hoveredLink ? href : undefined}
        tabIndex={-1}
        onClick={onClick}
        className={`absolute inset-0 block ${hoveredLink || onBlockClick ? 'cursor-pointer' : ''}`}
      >
        <span role="img" aria-label={summary} className="absolute inset-0 block" onMouseLeave={() => setHovered(null)}>
          {groups.map(([groupId, groupRects]) => (
            // Each group's layer covers the whole map, so only its blocks take the pointer, or the last group would take it all.
            <ArtworkColor key={groupId || 'loose'} color={groupColors.get(groupId)} className="pointer-events-none absolute inset-0">
              {groupRects.map((rect) => {
                const block = blocks[rect.blockIndex]
                const lit = !!activeGroupId && block.groupId === activeGroupId
                const dimmed = !!activeGroupId && !lit
                return (
                  <span
                    key={block.id || rect.blockIndex}
                    data-lossless={block.lossless || undefined}
                    onMouseEnter={() => setHovered(rect.blockIndex)}
                    className={[
                      blockClass,
                      'pointer-events-auto',
                      'bg-[color:var(--artwork,color-mix(in_oklab,var(--cb-color-text-soft)_55%,var(--cb-color-ground)))]',
                      block.lossless ? 'bg-[image:repeating-linear-gradient(45deg,color-mix(in_oklab,var(--cb-color-ground)_28%,transparent)_0_1px,transparent_1px_3px)]' : '',
                      'transition-[opacity,filter] duration-fast ease-standard motion-reduce:transition-none',
                      sweeping ? 'starting:opacity-0 duration-slow' : '',
                      hovered === rect.blockIndex ? 'brightness-[1.15]' : SHADES[shades[rect.blockIndex]],
                      lit ? 'outline-solid outline-(length:--cb-rule-row) outline-offset-[calc(var(--cb-rule-row)*-1)] outline-text' : '',
                      dimmed ? 'opacity-35' : '',
                    ].join(' ')}
                    // eslint-disable-next-line no-restricted-syntax -- runtime layout geometry and its sweep delay, not tokens
                    style={{
                      left: percent(rect.x),
                      top: percent(rect.y),
                      width: percent(rect.width),
                      height: percent(rect.height),
                      transitionDelay: sweeping ? `${(rect.blockIndex / rects.length) * 500}ms` : undefined,
                    }}
                  />
                )
              })}
            </ArtworkColor>
          ))}
        </span>
      </a>

      {hoveredBlock && (
        <ArtworkColor
          color={groupColors.get(hoveredBlock.groupId)}
          className={[
            'pointer-events-none absolute inset-x-xs z-10 flex items-center gap-xs bg-surface-raised p-xs',
            'border-solid border-0 border-s-[0.25rem] border-[color:var(--artwork,var(--cb-color-rule))]',
            atBottom ? 'bottom-xs' : 'top-xs',
          ].join(' ')}
        >
          {groupImages?.[hoveredBlock.groupId] && (
            <img src={groupImages[hoveredBlock.groupId]} alt="" className="size-[4rem] shrink-0 object-cover" />
          )}
          <span className="flex min-w-0 flex-col">
            {hoveredBlock.label && <span className="truncate type-body-s text-text">{hoveredBlock.label}</span>}
            {hoveredBlock.groupLabel && <span className="truncate type-body-s text-text-body">{hoveredBlock.groupLabel}</span>}
            <span className="truncate type-body-s tabular-nums text-text-soft">{[formatBytes(hoveredBlock.bytes), ...(hoveredBlock.details ?? [])].join(' · ')}</span>
          </span>
        </ArtworkColor>
      )}
    </div>
  )
}
