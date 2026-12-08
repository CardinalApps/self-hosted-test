import { cleanup, fireEvent, render as mount, screen } from '@testing-library/react'
import type { ReactElement } from 'react'
import { Provider } from 'react-redux'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { store } from '../../../store'
import { PauseAfterChip } from '../PauseAfterChip'
import { PlayerChrome } from '../PlayerChrome'
import { PlayerError } from '../PlayerError'
import { UpNext } from './UpNext'

const render = (ui: ReactElement) => {
  const view = mount(<Provider store={store}>{ui}</Provider>)

  return { ...view, rerender: (next: ReactElement) => view.rerender(<Provider store={store}>{next}</Provider>) }
}

const chrome = {
  title: 'Wing It!',
  position: 14,
  duration: 237,
  shown: true,
  onSeek: () => {},
  onTogglePlay: () => {},
  onSkip: () => {},
  onClose: () => {},
  volume: 1,
  muted: false,
  onVolume: () => {},
  onToggleMute: () => {},
}

describe('UpNext', () => {
  afterEach(cleanup)

  it('counts down and answers with its three buttons', () => {
    const onPlayNow = vi.fn()
    const onPauseAfter = vi.fn()
    const onKeepWatching = vi.fn()
    render(<UpNext seconds={7} subtitle="S1E3 · The Lamp" onPlayNow={onPlayNow} onPauseAfter={onPauseAfter} onKeepWatching={onKeepWatching} />)

    expect(screen.getByText('Next episode in 7')).toBeTruthy()
    expect(screen.getByText('S1E3 · The Lamp')).toBeTruthy()

    fireEvent.click(screen.getByTestId('up-next-play-now'))
    fireEvent.click(screen.getByTestId('up-next-pause-after'))
    fireEvent.click(screen.getByTestId('up-next-keep-watching'))

    expect(onPlayNow).toHaveBeenCalledOnce()
    expect(onPauseAfter).toHaveBeenCalledOnce()
    expect(onKeepWatching).toHaveBeenCalledOnce()
  })

  it('leaves the still out when there is none', () => {
    const { container } = render(<UpNext seconds={10} subtitle="S1E3" onPlayNow={() => {}} onPauseAfter={() => {}} onKeepWatching={() => {}} />)

    expect(container.querySelector('img')).toBeNull()
  })

  it('has a chip for after Pause after this', () => {
    render(<PauseAfterChip />)

    expect(screen.getByTestId('pause-after-chip').textContent).toBe('Pausing after this episode')
  })
})

describe('PlayerChrome', () => {
  afterEach(cleanup)

  it('shows the title, the times and the paused bars', () => {
    render(<PlayerChrome {...chrome} subtitle="S1E2 · The Circle" paused />)

    expect(screen.getByTestId('player-title').textContent).toBe('Wing It!')
    expect(screen.getByTestId('player-subtitle').textContent).toBe('S1E2 · The Circle')
    expect(screen.getByTestId('player-elapsed').textContent).toBe('0:14')
    expect(screen.getByTestId('player-remaining').textContent).toBe('-3:43')
    expect(screen.getByTestId('player-paused')).toBeTruthy()
    expect(screen.getByTestId('player-play-pause').getAttribute('aria-label')).toBe('Play')
  })

  it('draws a gathered seek where it will land', () => {
    render(<PlayerChrome {...chrome} paused={false} pending={44} />)

    expect(screen.getByTestId('player-elapsed').textContent).toBe('0:44')
    expect(screen.queryByTestId('player-paused')).toBeNull()
  })

  it('hides the transport, and the fullscreen button where there is no Fullscreen API', () => {
    render(<PlayerChrome {...chrome} paused={false} shown={false} />)

    expect(screen.queryByTestId('player-transport')).toBeNull()
    expect(screen.queryByTestId('player-fullscreen')).toBeNull()
  })

  it('asks for its commands', () => {
    const onSkip = vi.fn()
    const onTogglePlay = vi.fn()
    const onOptions = vi.fn()
    const onFullscreen = vi.fn()
    render(<PlayerChrome {...chrome} paused={false} onSkip={onSkip} onTogglePlay={onTogglePlay} onOptions={onOptions} onFullscreen={onFullscreen} />)

    fireEvent.click(screen.getByTestId('player-back'))
    fireEvent.click(screen.getByTestId('player-forward'))
    fireEvent.click(screen.getByTestId('player-play-pause'))
    fireEvent.click(screen.getByTestId('player-options'))
    fireEvent.click(screen.getByTestId('player-fullscreen'))

    expect(onSkip.mock.calls).toEqual([[-10], [10]])
    expect(onTogglePlay).toHaveBeenCalledOnce()
    expect(onOptions).toHaveBeenCalledOnce()
    expect(onFullscreen).toHaveBeenCalledOnce()
  })

  it('has previous and next only for a run, with next held at its last item', () => {
    const onPrevious = vi.fn()
    const onNext = vi.fn()
    const { rerender } = render(<PlayerChrome {...chrome} paused />)

    expect(screen.queryByTestId('player-previous')).toBeNull()
    expect(screen.queryByTestId('player-next')).toBeNull()

    rerender(<PlayerChrome {...chrome} paused onPrevious={onPrevious} onNext={onNext} />)
    fireEvent.click(screen.getByTestId('player-previous'))
    fireEvent.click(screen.getByTestId('player-next'))
    expect(onPrevious).toHaveBeenCalledOnce()
    expect(onNext).toHaveBeenCalledOnce()

    rerender(<PlayerChrome {...chrome} paused onPrevious={onPrevious} onNext={onNext} nextDisabled />)
    expect((screen.getByTestId('player-next') as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByTestId('player-previous') as HTMLButtonElement).disabled).toBe(false)
  })

  it('marks a speed other than normal on the transport', () => {
    const { rerender } = render(<PlayerChrome {...chrome} paused rate={1} />)

    expect(screen.queryByTestId('player-rate')).toBeNull()

    rerender(<PlayerChrome {...chrome} paused rate={1.5} />)
    expect(screen.getByTestId('player-rate').textContent).toBe('1.5×')
  })
})

describe('PlayerError', () => {
  afterEach(cleanup)

  it('says what went wrong and offers Retry only when it can help', () => {
    const onRetry = vi.fn()
    const { rerender } = render(<PlayerError title="Lost the connection to the Media Server" body="Couldn't reach demo." onRetry={onRetry} onClose={() => {}} />)

    fireEvent.click(screen.getByTestId('player-error-retry'))
    expect(onRetry).toHaveBeenCalledOnce()

    rerender(<PlayerError title="Couldn't load this video" body="Nothing to play." onClose={() => {}} />)
    expect(screen.queryByTestId('player-error-retry')).toBeNull()
  })
})
