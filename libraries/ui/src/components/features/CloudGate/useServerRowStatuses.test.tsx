import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import type { Root } from 'react-dom/client'

import useServerRowStatuses from './useServerRowStatuses'
import type { ServerRowStatuses } from './useServerRowStatuses'
import type { RowProbeDeps } from './rowProbe'
import type { CloudServerOption } from './servers'

const a = { instanceId: 'a', name: 'A', connectable: true }
const b = { instanceId: 'b', name: 'B', connectable: true }

let container: HTMLDivElement
let root: Root
let result: ServerRowStatuses

// Each negotiation waits for the test to answer it, and records whether it was cancelled first.
const controllable = () => {
  const pending = new Map<string, { answer: () => void, signal: AbortSignal }>()

  const deps: RowProbeDeps = {
    negotiate: (instanceId, signal) => new Promise((resolve) => {
      pending.set(instanceId, { answer: () => resolve({ kind: 'offline' }), signal })
    }),
    walk: vi.fn(),
    probe: vi.fn(),
    publicUsers: vi.fn(),
  }

  return { deps, pending }
}

const Harness = ({ servers, deps, concurrency }: { servers: CloudServerOption[], deps: RowProbeDeps, concurrency?: number }) => {
  result = useServerRowStatuses(servers, { deps, concurrency })
  return null
}

const render = (props: Parameters<typeof Harness>[0]) => act(() => root.render(<Harness {...props} />))

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  container = document.createElement('div')
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  vi.unstubAllGlobals()
})

describe('useServerRowStatuses', () => {
  it('reads every row as checking, then fills each in as its check lands', async () => {
    const { deps, pending } = controllable()

    render({ servers: [a, b], deps })
    expect(result.probes).toEqual({ a: { status: 'checking' }, b: { status: 'checking' } })

    await act(async () => pending.get('b')!.answer())
    expect(result.probes).toEqual({ a: { status: 'checking' }, b: { status: 'offline' } })
  })

  it('checks no more rows at once than it is allowed', async () => {
    const { deps, pending } = controllable()

    render({ servers: [a, b], deps, concurrency: 1 })
    expect([...pending.keys()]).toEqual(['a'])

    await act(async () => pending.get('a')!.answer())
    expect([...pending.keys()]).toEqual(['a', 'b'])
  })

  it('cancels the checks in flight on unmount', () => {
    const { deps, pending } = controllable()

    render({ servers: [a], deps })
    act(() => root.unmount())
    root = createRoot(container)

    expect(pending.get('a')!.signal.aborted).toBe(true)
  })

  // A re-fetched list that changed starts over, and the old round's answers are dropped
  it('cancels the old round when the list changes, and ignores what it answers', async () => {
    const { deps, pending } = controllable()

    render({ servers: [a], deps })
    const first = pending.get('a')!

    render({ servers: [a, b], deps })
    expect(first.signal.aborted).toBe(true)

    await act(async () => first.answer())
    expect(result.probes.a).toEqual({ status: 'checking' })
  })

  it('does not start over for a list fetched again with the same rows', () => {
    const { deps, pending } = controllable()

    render({ servers: [a], deps })
    const first = pending.get('a')!

    render({ servers: [{ ...a }], deps })
    expect(first.signal.aborted).toBe(false)
  })

  it('checks every row again on refresh', () => {
    const { deps, pending } = controllable()

    render({ servers: [a], deps })
    const first = pending.get('a')!

    act(() => result.refresh())
    expect(first.signal.aborted).toBe(true)
    expect(pending.get('a')).not.toBe(first)
  })
})
