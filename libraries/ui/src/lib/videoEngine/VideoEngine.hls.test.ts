import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import VideoEngine from './VideoEngine'
import type { VideoSource } from '../../components/features/VideoPlayer/types'

type Listener = (event: string, data: { fatal: boolean, details: string, response?: { code: number } }) => void

// hls.js as the engine uses it: every instance made is kept, so a test can read what it was told.
const made = vi.hoisted(() => ({ players: [] as FakeHls[], supported: true }))

class FakeHls {
  static Events = { ERROR: 'hlsError' }
  static isSupported = () => made.supported

  config: { startPosition: number }
  loaded: string | null = null
  media: HTMLMediaElement | null = null
  destroyed = false
  listeners: Listener[] = []

  constructor(config: { startPosition: number }) {
    this.config = config
    made.players.push(this)
  }

  on(_event: string, listener: Listener) { this.listeners.push(listener) }
  loadSource(url: string) { this.loaded = url }
  attachMedia(media: HTMLMediaElement) { this.media = media }
  destroy() { this.destroyed = true }
  fail(data: { fatal: boolean, details: string, response?: { code: number } }) { this.listeners.forEach((listener) => listener('hlsError', data)) }
}

vi.mock('hls.js', () => ({ default: FakeHls }))

const source: VideoSource = {
  videoId: 'a',
  src: 'http://localhost/stream/a',
  mimeType: 'video/x-matroska',
  title: 'A',
  subtitles: [],
  chapters: [],
  durationSeconds: 60,
}

const MASTER = 'http://localhost/api/v1/transcode/sessions/s1/master.m3u8'

// Lets the engine's dynamic import of hls.js, and what follows it, run.
const attached = () => vi.waitFor(() => expect(made.players.at(-1)?.media).toBeTruthy())

let paused = true

beforeEach(() => {
  paused = true
  made.players = []
  made.supported = true

  vi.spyOn(HTMLMediaElement.prototype, 'paused', 'get').mockImplementation(() => paused)
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {})
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => {
    paused = false

    return Promise.resolve()
  })
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {
    paused = true
  })
})

afterEach(() => {
  vi.restoreAllMocks()
  document.body.innerHTML = ''
})

describe('VideoEngine, playing an HLS stream', () => {
  it('hands the stream to hls.js at the start position, and leaves the file alone', async () => {
    const engine = new VideoEngine()

    engine.load(source, 90, MASTER)
    await attached()

    const [hls] = made.players
    expect(hls.loaded).toBe(MASTER)
    expect(hls.media).toBe(engine.element)
    expect(hls.config.startPosition).toBe(90)
    expect(engine.element.getAttribute('src')).toBeNull()
    expect(engine.getPosition()).toBe(90)
  })

  it('starts a play asked for during the set-up once the stream is attached', async () => {
    const engine = new VideoEngine()

    engine.load(source, 0, MASTER)
    engine.play()
    expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled()

    await attached()
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalledOnce()
  })

  it('reports a fatal stream error with the answer the server gave, and lets go of the stream', async () => {
    const engine = new VideoEngine()
    const onError = vi.fn()
    engine.setHandlers({ onError })

    engine.load(source, 0, MASTER)
    await attached()
    const [hls] = made.players

    hls.fail({ fatal: false, details: 'bufferStalledError' })
    expect(onError).not.toHaveBeenCalled()

    hls.fail({ fatal: true, details: 'fragLoadError', response: { code: 503 } })
    expect(onError).toHaveBeenCalledWith('hls fragLoadError 503')
    expect(hls.destroyed).toBe(true)
  })

  it("reports a 404 at once, though hls.js doesn't yet call it fatal: the conversion has ended", async () => {
    const engine = new VideoEngine()
    const onError = vi.fn()
    engine.setHandlers({ onError })

    engine.load(source, 0, MASTER)
    await attached()

    made.players[0].fail({ fatal: false, details: 'fragLoadError', response: { code: 404 } })
    expect(onError).toHaveBeenCalledWith('hls fragLoadError 404')
    expect(made.players[0].destroyed).toBe(true)
  })

  it('lets go of the stream when another source loads or the engine unloads', async () => {
    const engine = new VideoEngine()

    engine.load(source, 0, MASTER)
    await attached()
    engine.load({ ...source, src: 'http://localhost/stream/b' })

    expect(made.players[0].destroyed).toBe(true)
    expect(engine.element.getAttribute('src')).toBe('http://localhost/stream/b')

    engine.load(source, 0, MASTER)
    await vi.waitFor(() => expect(made.players[1]?.media).toBeTruthy())
    engine.unload()
    expect(made.players[1].destroyed).toBe(true)
  })

  it('drops a stream whose set-up finishes after another load began', async () => {
    const engine = new VideoEngine()

    engine.load(source, 0, MASTER)
    engine.load({ ...source, src: 'http://localhost/stream/b' })
    await new Promise((resolve) => setTimeout(resolve, 0))

    expect(made.players).toHaveLength(0)
  })

  it('gives the playlist to the element where only the browser itself plays HLS', async () => {
    made.supported = false
    vi.spyOn(HTMLMediaElement.prototype, 'canPlayType').mockImplementation((type) => (type === 'application/vnd.apple.mpegurl' ? 'maybe' : ''))
    const engine = new VideoEngine()

    engine.load(source, 0, MASTER)
    await vi.waitFor(() => expect(engine.element.getAttribute('src')).toBe(MASTER))
    expect(made.players).toHaveLength(0)
  })

  it('reports that it cannot play HLS where nothing does', async () => {
    made.supported = false
    vi.spyOn(HTMLMediaElement.prototype, 'canPlayType').mockImplementation(() => '')
    const engine = new VideoEngine()
    const onError = vi.fn()
    engine.setHandlers({ onError })

    engine.load(source, 0, MASTER)
    await vi.waitFor(() => expect(onError).toHaveBeenCalledWith('hls unsupported'))
  })
})
