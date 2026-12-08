import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import VideoEngine from './VideoEngine'
import type { VideoSource } from '../../components/features/VideoPlayer/types'

const source = (extra: Partial<VideoSource> = {}): VideoSource => ({
  videoId: 'a',
  src: 'http://localhost/stream/a',
  mimeType: 'video/mp4',
  title: 'A',
  poster: 'http://localhost/poster/a.jpg',
  subtitles: [
    { id: 'en', label: 'English', language: 'en', src: 'http://localhost/en.vtt', kind: 'external' },
    { id: 'embedded', label: 'Inside', kind: 'embedded' },
  ],
  chapters: [{ startMs: 0, title: 'One' }, { startMs: 5000, title: 'Two' }],
  durationSeconds: 60,
  ...extra,
})

/* jsdom has media elements but cannot play one, so the parts of the element the engine leans on are
   stood in for: whether it is paused, how much it has loaded, and play/pause/load themselves. */
let paused = true
let readyState = 0

beforeEach(() => {
  paused = true
  readyState = 0

  vi.spyOn(HTMLMediaElement.prototype, 'paused', 'get').mockImplementation(() => paused)
  vi.spyOn(HTMLMediaElement.prototype, 'readyState', 'get').mockImplementation(() => readyState)
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {})
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function play(this: HTMLMediaElement) {
    paused = false
    this.dispatchEvent(new Event('playing'))

    return Promise.resolve()
  })
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(function pause(this: HTMLMediaElement) {
    paused = true
    this.dispatchEvent(new Event('pause'))
  })

  if (!URL.createObjectURL) {
    URL.createObjectURL = () => 'blob:chapters'
    URL.revokeObjectURL = () => {}
  }
})

afterEach(() => {
  vi.restoreAllMocks()
  document.body.innerHTML = ''
})

describe('VideoEngine', () => {
  it('keeps its element in the document from the start, parked until a view adopts it', () => {
    const engine = new VideoEngine()
    const view = document.createElement('div')

    expect(engine.element.isConnected).toBe(true)

    document.body.appendChild(view)
    engine.adopt(view)
    expect(engine.element.parentNode).toBe(view)

    engine.park()
    expect(engine.element.isConnected).toBe(true)
    expect(engine.element.parentNode).not.toBe(view)
  })

  it('loads a source with its poster, its selectable subtitles and a chapters track', () => {
    const engine = new VideoEngine()

    engine.load(source())

    const tracks = Array.from(engine.element.querySelectorAll('track'))

    expect(engine.element.getAttribute('src')).toBe('http://localhost/stream/a')
    expect(engine.element.getAttribute('poster')).toBe('http://localhost/poster/a.jpg')
    expect(tracks.map((track) => track.kind)).toEqual(['subtitles', 'chapters'])
    expect(tracks[0].id).toBe('en')
  })

  it('holds a seek until the element has read the file, then lands on it', () => {
    const engine = new VideoEngine()

    engine.load(source(), 42)
    expect(engine.getPosition()).toBe(42)

    readyState = HTMLMediaElement.HAVE_METADATA
    engine.element.dispatchEvent(new Event('loadedmetadata'))

    expect(engine.element.currentTime).toBe(42)
  })

  it('tells the driver when the element stops on its own, and not when it was told to', () => {
    const engine = new VideoEngine()
    const onPausedExternally = vi.fn()

    engine.setHandlers({ onPausedExternally })
    engine.load(source())
    readyState = HTMLMediaElement.HAVE_METADATA
    engine.element.dispatchEvent(new Event('loadedmetadata'))

    engine.play()
    engine.pause()
    expect(onPausedExternally).not.toHaveBeenCalled()

    engine.play()
    paused = true
    engine.element.dispatchEvent(new Event('pause'))
    expect(onPausedExternally).toHaveBeenCalledTimes(1)
  })

  it('reports a refused autoplay, which a press of play gets past', async () => {
    const engine = new VideoEngine()
    const onPlayRefused = vi.fn()
    const onError = vi.fn()

    vi.mocked(HTMLMediaElement.prototype.play).mockImplementationOnce(() => (
      Promise.reject(Object.assign(new Error('no'), { name: 'NotAllowedError' }))
    ))

    engine.setHandlers({ onPlayRefused, onError })
    engine.load(source())
    engine.play()
    await Promise.resolve()
    await Promise.resolve()

    expect(onPlayRefused).toHaveBeenCalledTimes(1)
    expect(onError).not.toHaveBeenCalled()
  })

  it('takes its element out of the document when destroyed', () => {
    const engine = new VideoEngine()

    engine.load(source())
    engine.destroy()

    expect(engine.element.isConnected).toBe(false)
    expect(engine.element.getAttribute('src')).toBeNull()
  })
})
