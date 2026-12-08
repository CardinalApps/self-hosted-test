import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { Provider } from 'react-redux'

import { store } from '../../../store'
import { videoActions } from '../../../store/slices/video'
import { PRESENTATION } from '../../../store/slices/video/constants'

import PipWindow from './PipWindow'

vi.mock('./VideoPlayer', () => ({ default: () => null }))

const PLAYER_ID = 'pip-window-test'

let requestFullscreen: ReturnType<typeof vi.fn>

beforeEach(() => {
  // Never settles, as a request the browser is still deciding on
  requestFullscreen = vi.fn(() => new Promise<void>(() => undefined))
  Element.prototype.requestFullscreen = requestFullscreen as unknown as Element['requestFullscreen']

  store.dispatch(videoActions.open({
    playerId: PLAYER_ID,
    queueId: 'q1',
    sources: [{
      videoId: 'v1',
      src: '/stream/v1',
      mimeType: 'video/mp4',
      title: 'v1',
      subtitles: [],
      chapters: [],
      queueItemId: 'item-v1',
    }],
    autoplay: false,
  }))
})

afterEach(() => {
  cleanup()
  store.dispatch(videoActions.close({ playerId: PLAYER_ID }))
  delete (Element.prototype as Partial<Element>).requestFullscreen
})

describe('PipWindow', () => {
  it('asks the browser for fullscreen once', () => {
    store.dispatch(videoActions.setPresentation({ playerId: PLAYER_ID, presentation: PRESENTATION.FULLSCREEN }))

    render(
      <StrictMode>
        <Provider store={store}>
          <PipWindow
            playerId={PLAYER_ID}
            viewport={{ width: 1280, height: 720 }}
            freeform={false}
            cascade={0}
            zIndex={1}
            isFront
          />
        </Provider>
      </StrictMode>,
    )

    expect(requestFullscreen).toHaveBeenCalledTimes(1)
  })
})
