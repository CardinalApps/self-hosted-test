import { useEffect, useRef, useState } from 'react'
import type { PropsWithChildren, ReactNode } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import clsx from 'clsx'
import Loading from '../../../layout/Loading'

import useContextAwareLink from '../../../../hooks/useContextAwareLink'
import { CardinalApp } from '../../../../lib/env/cardinal'
import { AdminRoutes } from '../../../../lib/net/router'
import { useAppSelector } from '../../../../hooks/useAppSelector'
import useElementSize from '../../../../hooks/useElementSize'
import { useVirtualPaging, useVirtualRows } from '../../../../hooks/useVirtualRows'
import { PaginationParams, RTKPage } from '../../../../store/types/api'
import Card from '../../../layout/Card'
import Icon from '../../../typography/Icon'
import Button from '../../../interaction/Button'
import H5 from '../../../typography/H5'
import { librarySelectors } from '../../../../store/slices/library'

import i18n from '../i18n'

type VirtualProps = {
  virtualViewName: string,
  className?: string | string[],
  toolbarName?: string,
  gap?: number,
  data: {
    pages: RTKPage[],
    pageParams: PaginationParams[],
  },
  getItem: (data: Record<string, unknown>) => ReactNode,
  isSuccess: boolean,
  isLoading: boolean,
  itemHeight: number,
  itemWidth: number | '100%',
  scrollRestorationKey?: string,
  hasNextPage: boolean,
  hasPreviousPage: boolean,
  fetchNextPage: () => void,
  fetchPreviousPage: () => void,
  isFetchingNextPage: boolean,
  isFetchingPreviousPage: boolean,
  emptyTitle?: string,
  emptyMessage?: string,
  emptyButton?: boolean | React.ReactNode,
  'data-testid'?: string,
}

/**
 * Determine how many items go in each row for the current screen size.
 */
const calcItemsPerRow = (boxWidth, itemWidth): number => {
  if (itemWidth === '100%') {
    return 1
  } else {
    // Expect a numeric value if not `100%`
    return Math.floor(boxWidth / (itemWidth + 20)) || 1
  }
}

/**
 * When paired with RTK infinite scroll queries, this implements bidirectional
 * virtualized scrolling.
 */
function VirtualLayout({
  virtualViewName,
  className,
  data,
  getItem,
  gap = 20,
  isSuccess,
  isLoading,
  itemHeight,
  itemWidth,
  hasNextPage,
  hasPreviousPage,
  fetchNextPage,
  fetchPreviousPage,
  isFetchingNextPage,
  isFetchingPreviousPage,
  emptyTitle,
  emptyMessage,
  emptyButton,
  ...props
}: PropsWithChildren<VirtualProps>) {
  const indexingLink = useContextAwareLink(CardinalApp.ADMIN, AdminRoutes.indexing)
  const libraries = useAppSelector(librarySelectors.current)
  const boxRef = useRef(null)
  const { width: boxWidth } = useElementSize(boxRef)
  const parentRef = useRef<HTMLDivElement>(null)
  const [itemsPerRow, setItemsPerRow] = useState(calcItemsPerRow(boxWidth, itemWidth))

  const rows = useVirtualRows({ virtualViewName, data, itemsPerRow })
  const { cachedItems: cachedRTKData, totalItems, numRows } = rows

  /**
   * Gets the items for a single row.
   */
  const getRowItems = (rowIndex: number) => {
    const rowItems = rows.getRowItems(rowIndex)

    // One item per row. Rows outside the cached data window render empty until their page loads
    if (itemsPerRow === 1) {
      return rowItems[0] ? getItem(rowItems[0]) : null
    }

    // Multiple items per row
    return rowItems.filter(Boolean).map((data) => getItem(data))
  }

  const rowVirtualizer = useVirtualizer({
    count: numRows,
    estimateSize: () => itemHeight,
    getScrollElement: () => parentRef.current,
    overscan: 4,
    gap,
    paddingStart: 88,
    paddingEnd: 20,
    onChange: rows.onChange,
  })

  useVirtualPaging(rowVirtualizer, rows, {
    isSuccess,
    hasNextPage,
    hasPreviousPage,
    fetchNextPage,
    fetchPreviousPage,
    isFetchingNextPage,
    isFetchingPreviousPage,
  })

  /**
   * Update the items per row when the width is resized.
   */
  useEffect(() => {
    setItemsPerRow(calcItemsPerRow(boxWidth, itemWidth))
  }, [boxWidth])

  /**
   * Trigger a rerender when the number of items per row changes.
   */
  useEffect(() => {
    rowVirtualizer.measure()
  }, [itemsPerRow])

  /**
   * Trigger a rerender when libraries change.
   */
  useEffect(() => {
    rowVirtualizer.measure()
  }, [libraries.toString(), numRows])

  return (
    <div {...props} className={clsx('virtual-layout', className)}>
      {isLoading && <div className="virtual-loading"><Loading /></div>}
      {isSuccess && totalItems === 0 && (
        <div className="virtual-empty">
          <Card
            border={0}
            shadow={1}
            bg={1}
            header={<Icon fa="fas fa-info-circle" hoverType={null} />}
            footer={!!emptyButton && !!indexingLink.path && (
              <Button href={indexingLink.path} solid={true}>
                {i18n['virtual.empty.button']['en']}
              </Button>
            )}
          >
            <>
              <H5>{emptyTitle || i18n['virtual.empty.title']['en']}</H5>
              <p dangerouslySetInnerHTML={{ __html: emptyMessage || i18n['virtual.empty.desc']['en'] }} />
            </>
          </Card>
        </div>
      )}
      <div
        ref={parentRef}
        className={clsx('virtual-root')}
        style={{
          width: '100%',
          overflow: 'auto',
          position: 'relative',
        }}>
        <div
          ref={boxRef}
          className="virtual-box"
          style={{
            height: `${rowVirtualizer.getTotalSize()}px`,
            width: '100%',
            position: 'relative',
          }}
        >
          {
            data
            && !!cachedRTKData?.length
            && rowVirtualizer.getVirtualItems().map((virtualRow) => {
              return (
                <div
                  ref={rowVirtualizer.measureElement}
                  key={virtualRow.index}
                  className="virtual-row"
                  data-row-index={virtualRow.index}
                  data-index={virtualRow.index}
                  style={{
                    height: `${virtualRow.size}px`,
                    transform: `translateY(${virtualRow.start}px)`,
                  }}
                >
                  {getRowItems(virtualRow.index)}
                </div>
              )
            },
          )}
        </div>
      </div>
    </div>
  )
}

export default VirtualLayout
