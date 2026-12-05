import { describe, expect, it } from 'vitest'

import { itemRange, itemsOfRow, pageParamForView, pagesToFetch, rowCount } from './useVirtualRows'

const items = (from: number, count: number) => Array.from({ length: count }, (_, i) => from + i)

describe('rowCount', () => {
  it('rounds a partial last row up', () => {
    expect(rowCount(138, 5)).toBe(28)
    expect(rowCount(140, 5)).toBe(28)
    expect(rowCount(0, 5)).toBe(0)
  })
})

describe('itemsOfRow', () => {
  it('takes a row of items from the start of the cache', () => {
    expect(itemsOfRow(items(0, 40), 0, 1, 5)).toEqual([5, 6, 7, 8, 9])
  })

  it('offsets rows by where the cached window starts', () => {
    const cached = items(80, 40)
    expect(itemsOfRow(cached, 80, 16, 5)).toEqual([80, 81, 82, 83, 84])
    expect(itemsOfRow(cached, 80, 23, 5)).toEqual([115, 116, 117, 118, 119])
  })

  it('leaves a row before the cached window empty', () => {
    expect(itemsOfRow(items(80, 40), 80, 15, 5)).toEqual([])
    expect(itemsOfRow(items(80, 40), 80, 79, 1)).toEqual([])
  })

  it('leaves a row after the cached window empty, and cuts a partial last row short', () => {
    expect(itemsOfRow(items(0, 40), 0, 8, 5)).toEqual([])
    expect(itemsOfRow(items(120, 18), 120, 27, 5)).toEqual([135, 136, 137])
  })
})

describe('itemRange', () => {
  it('counts the items in the visible rows from 1', () => {
    expect(itemRange(1, 3, 5, 138)).toEqual({ start: 1, end: 15 })
    expect(itemRange(4, 6, 5, 138)).toEqual({ start: 16, end: 30 })
  })

  it('stops at the total', () => {
    expect(itemRange(26, 28, 5, 138)).toEqual({ start: 126, end: 138 })
  })
})

describe('pagesToFetch', () => {
  const window = { itemsPerRow: 5, trailingSkip: 40, leadingSkip: 120 }

  it('fetches nothing while the visible rows are inside the cached pages', () => {
    expect(pagesToFetch({ ...window, firstRow: 10, lastRow: 20 })).toEqual({ next: false, previous: false })
  })

  it('fetches the next page once the last row passes the start of the last cached page', () => {
    expect(pagesToFetch({ ...window, firstRow: 20, lastRow: 25 })).toEqual({ next: true, previous: false })
  })

  it('fetches the previous page once the first row comes before the first cached page', () => {
    expect(pagesToFetch({ ...window, firstRow: 7, lastRow: 12 })).toEqual({ next: false, previous: true })
  })
})

describe('pageParamForView', () => {
  it('starts on the first page without a saved view', () => {
    expect(pageParamForView(undefined)).toEqual({ take: 40, skip: 0 })
  })

  it('starts on the page that holds the first saved item', () => {
    expect(pageParamForView({ start: 40 })).toEqual({ take: 40, skip: 0 })
    expect(pageParamForView({ start: 41 })).toEqual({ take: 40, skip: 40 })
    expect(pageParamForView({ start: 126 }, 20)).toEqual({ take: 20, skip: 120 })
  })
})
