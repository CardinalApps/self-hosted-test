import type Hls from 'hls.js'

import { chaptersToVTT } from '../../components/features/VideoPlayer/chapters'
import { withRelayCredential } from '../mediaServer/resourceUrl'

import type { VideoSource } from '../../components/features/VideoPlayer/types'

export type VideoEngineHandlers = {
  // The element stopped without being asked to: the OS took the audio, a headset was unplugged
  onPausedExternally: () => void,
  // The browser refused to start playback without a gesture from the viewer
  onPlayRefused: () => void,
  onBuffering: (buffering: boolean) => void,
  onDuration: (seconds: number) => void,
  onEnded: () => void,
  onError: (message: string) => void,
}

type Listener = () => void

const NOOP_HANDLERS: VideoEngineHandlers = {
  onPausedExternally: () => {},
  onPlayRefused: () => {},
  onBuffering: () => {},
  onDuration: () => {},
  onEnded: () => {},
  onError: () => {},
}

const PARKING_LOT_ID = 'video-engine-parking-lot'

const NATIVE_HLS = 'application/vnd.apple.mpegurl'

/* Where an element waits while no view is showing it. It has to stay in the document: an element
   that leaves the document and comes back later is paused on the way out, while one that moves
   straight from one parent to another in the same task keeps playing. */
const parkingLot = (): HTMLElement => {
  const existing = document.getElementById(PARKING_LOT_ID)

  if (existing) {
    return existing
  }

  const lot = document.createElement('div')

  lot.id = PARKING_LOT_ID
  lot.setAttribute('aria-hidden', 'true')
  Object.assign(lot.style, {
    position: 'fixed',
    width: '0',
    height: '0',
    overflow: 'hidden',
    pointerEvents: 'none',
  })
  document.body.appendChild(lot)

  return lot
}

/**
 * One player's playback, the way a Howl is one track's: a `<video>` element this object creates and
 * owns, and never React. Views borrow the element with `adopt()` and hand it back with `park()`, so
 * the same element can move between a picture-in-picture window, fullscreen and a theater without
 * a reload. The driver is the only thing that tells it what to do; views only read from it.
 */
export default class VideoEngine {
  readonly element: HTMLVideoElement

  private handlers: VideoEngineHandlers = NOOP_HANDLERS
  private source: VideoSource | null = null
  private wantsToPlay = false
  private loading = false
  // An HLS stream being set up: its player is fetched the first time one is needed.
  private attaching = false
  private hls: Hls | null = null
  // Counts loads, so a stream that finishes setting up after another load began is dropped.
  private loadCount = 0
  private pendingSeek: number | null = null
  private subtitleId: string | null = null
  private chapterUrl: string | null = null
  private positionListeners = new Set<Listener>()
  private bufferedListeners = new Set<Listener>()
  private frameRequest: number | null = null
  private positionSnapshot = 0
  private bufferedSnapshot = 0
  private destroyed = false

  constructor() {
    const element = document.createElement('video')

    element.playsInline = true
    element.preload = 'metadata'
    element.preservesPitch = true
    element.className = 'video-engine-element'

    this.element = element
    this.listen()
    parkingLot().appendChild(element)
  }

  setHandlers(handlers: Partial<VideoEngineHandlers>) {
    this.handlers = { ...NOOP_HANDLERS, ...handlers }
  }

  get currentSource() {
    return this.source
  }

  /* Starts a new file, landing on `startAt` once the element has read enough of it to seek. With
     `hlsUrl`, the source plays from that HLS stream (the server's conversion of it) instead of its
     own file. */
  load(source: VideoSource, startAt = 0, hlsUrl?: string) {
    const { element } = this

    this.detachHls()
    this.source = source
    this.loading = true
    this.pendingSeek = startAt > 0 ? startAt : null

    if (!hlsUrl) {
      element.src = source.src
    }

    if (source.poster) {
      element.poster = source.poster
    } else {
      element.removeAttribute('poster')
    }

    this.buildTracks(source)

    if (hlsUrl) {
      void this.attachHls(hlsUrl, startAt)
    } else {
      element.load()
    }

    this.notifyPosition()
  }

  // Lets go of the file without destroying the element, for a source the browser cannot decode
  unload() {
    const { element } = this

    this.detachHls()
    this.source = null
    this.loading = false
    this.pendingSeek = null
    this.wantsToPlay = false
    element.pause()
    element.removeAttribute('src')
    element.removeAttribute('poster')
    this.buildTracks(null)
    element.load()
  }

  play() {
    this.wantsToPlay = true

    // A stream still being set up starts on its own once it's attached
    if (!this.source || this.attaching || !this.element.paused) {
      return
    }

    this.element.play().catch((error: DOMException) => {
      /* A newer load or pause interrupting this play is the element doing what it was told. A
         refusal is the browser's autoplay policy, which a press of play gets past. */
      if (error?.name === 'NotAllowedError') {
        this.wantsToPlay = false
        this.handlers.onPlayRefused()
      } else if (error?.name !== 'AbortError') {
        this.handlers.onError(error?.message ?? String(error))
      }
    })
  }

  pause() {
    this.wantsToPlay = false

    if (!this.element.paused) {
      this.element.pause()
    }
  }

  // Seeks now, or on the next loadedmetadata if the element has not read the file's header yet
  seek(seconds: number) {
    const target = Math.max(0, seconds)

    if (this.element.readyState >= HTMLMediaElement.HAVE_METADATA && !this.loading) {
      this.element.currentTime = target
    } else {
      this.pendingSeek = target
    }

    this.notifyPosition()
  }

  setVolume(volume: number) {
    this.element.volume = Math.min(Math.max(volume, 0), 1)
  }

  setMuted(muted: boolean) {
    this.element.muted = muted
  }

  setRate(rate: number) {
    this.element.defaultPlaybackRate = rate
    this.element.playbackRate = rate
  }

  // Only one subtitle track shows at a time; the rest stay loaded and hidden
  setSubtitle(subtitleId: string | null) {
    this.subtitleId = subtitleId

    Array.from(this.element.textTracks ?? []).forEach((track) => {
      if (track.kind !== 'subtitles') {
        return
      }

      track.mode = track.id === subtitleId ? 'showing' : 'disabled'
    })
  }

  getPosition(): number {
    if (this.pendingSeek !== null) {
      return this.pendingSeek
    }

    return this.element.currentTime || 0
  }

  getDuration(): number {
    const { duration } = this.element

    return Number.isFinite(duration) ? duration : this.source?.durationSeconds ?? 0
  }

  // How far ahead of the playhead the element has the file, for the seek bar's buffered shading
  getBufferedEnd(): number {
    const { buffered, currentTime } = this.element

    for (let index = 0; index < buffered.length; index++) {
      if (buffered.start(index) <= currentTime + 0.5 && buffered.end(index) >= currentTime) {
        return buffered.end(index)
      }
    }

    return 0
  }

  /* What subscribers were last told. useSyncExternalStore needs the same answer from two reads in a
     row, and a playing element's currentTime moves on between them. */
  getPositionSnapshot = (): number => this.positionSnapshot

  getBufferedSnapshot = (): number => this.bufferedSnapshot

  isPaused(): boolean {
    return this.element.paused
  }

  /* For useSyncExternalStore. While playing, a listener hears about every frame the element paints,
     so a seek bar moves as smoothly as the film; otherwise it hears about seeks and time updates. */
  subscribePosition = (listener: Listener) => {
    this.positionListeners.add(listener)
    this.startFrameLoop()

    return () => {
      this.positionListeners.delete(listener)

      if (!this.positionListeners.size) {
        this.stopFrameLoop()
      }
    }
  }

  subscribeBuffered = (listener: Listener) => {
    this.bufferedListeners.add(listener)

    return () => {
      this.bufferedListeners.delete(listener)
    }
  }

  // Moves the element into a view. A move within one task, so a playing film does not stop
  adopt(container: HTMLElement) {
    if (!this.destroyed && this.element.parentNode !== container) {
      container.appendChild(this.element)
    }
  }

  park() {
    if (!this.destroyed) {
      parkingLot().appendChild(this.element)
    }
  }

  destroy() {
    this.destroyed = true
    this.stopFrameLoop()
    this.positionListeners.clear()
    this.bufferedListeners.clear()
    this.handlers = NOOP_HANDLERS
    this.unload()
    this.element.remove()
  }

  /* Plays an HLS stream through hls.js, which feeds the element through Media Source Extensions.
     Where those are missing and the browser plays HLS itself (an older iPhone), the element takes
     the playlist. On the relay each request carries the cloud token in its query, as an element's
     own requests do; a playlist the element reads itself can only carry it on the first. */
  private async attachHls(url: string, startAt: number) {
    const { element } = this
    const count = this.loadCount

    this.attaching = true

    let HlsPlayer: typeof Hls | null = null

    try {
      HlsPlayer = (await import('hls.js')).default
    } catch {
      HlsPlayer = null
    }

    if (count !== this.loadCount || this.destroyed) {
      return
    }

    this.attaching = false

    if (HlsPlayer?.isSupported()) {
      const hls = new HlsPlayer({
        startPosition: startAt > 0 ? startAt : -1,
        xhrSetup: (xhr, requestUrl) => xhr.open('GET', withRelayCredential(requestUrl), true),
      })

      hls.on(HlsPlayer.Events.ERROR, (_event, data) => {
        const status = data.response?.code
        /* A 404 is the server having no trace of the stream: the conversion has ended. hls.js
           would keep trying for a while before giving up, and nothing it tries can bring it back. */
        const gone = status === 404

        if ((!data.fatal && !gone) || this.hls !== hls) {
          return
        }

        this.detachHls()
        this.handlers.onError(`hls ${data.details}${status ? ` ${status}` : ''}`)
      })

      this.hls = hls
      hls.loadSource(url)
      hls.attachMedia(element)
    } else if (element.canPlayType(NATIVE_HLS)) {
      element.src = withRelayCredential(url)
      element.load()
    } else {
      this.handlers.onError('hls unsupported')

      return
    }

    if (this.wantsToPlay) {
      this.play()
    }
  }

  private detachHls() {
    this.loadCount += 1
    this.attaching = false
    this.hls?.destroy()
    this.hls = null
  }

  private listen() {
    const { element } = this

    element.addEventListener('loadedmetadata', () => {
      this.loading = false
      this.handlers.onDuration(this.getDuration())

      if (this.pendingSeek !== null) {
        element.currentTime = this.pendingSeek
        this.pendingSeek = null
      }

      // Tracks are only listed once the element has metadata, so the selection is applied again
      this.setSubtitle(this.subtitleId)
      this.notifyPosition()
    })

    element.addEventListener('durationchange', () => {
      if (!this.loading) {
        this.handlers.onDuration(this.getDuration())
      }
    })

    element.addEventListener('waiting', () => this.handlers.onBuffering(true))
    element.addEventListener('canplay', () => this.handlers.onBuffering(false))

    element.addEventListener('playing', () => {
      this.handlers.onBuffering(false)
      this.startFrameLoop()
    })

    /* A pause the driver asked for, or one the element makes while loading a new file, is not news.
       Anything else is the element stopping on its own, and the store has to hear about it. */
    element.addEventListener('pause', () => {
      if (this.wantsToPlay && !this.loading && !element.ended) {
        this.wantsToPlay = false
        this.handlers.onPausedExternally()
      }

      this.notifyPosition()
    })

    element.addEventListener('ended', () => {
      this.wantsToPlay = false
      this.handlers.onEnded()
    })

    element.addEventListener('error', () => {
      if (this.source) {
        this.handlers.onError(element.error?.message || `media error ${element.error?.code ?? ''}`.trim())
      }
    })

    element.addEventListener('timeupdate', () => {
      this.notifyPosition()
      this.notifyBuffered()
    })
    element.addEventListener('seeking', () => this.notifyPosition())
    element.addEventListener('seeked', () => this.notifyPosition())
    element.addEventListener('progress', () => this.notifyBuffered())
  }

  private buildTracks(source: VideoSource | null) {
    const { element } = this

    element.querySelectorAll('track').forEach((track) => track.remove())

    if (this.chapterUrl) {
      URL.revokeObjectURL(this.chapterUrl)
      this.chapterUrl = null
    }

    if (!source) {
      return
    }

    source.subtitles
      .filter((subtitle) => subtitle.kind === 'external' && !!subtitle.src)
      .forEach((subtitle) => {
        const track = document.createElement('track')

        track.kind = 'subtitles'
        track.id = subtitle.id
        track.label = subtitle.label
        track.src = subtitle.src as string

        if (subtitle.language) {
          track.srclang = subtitle.language
        }

        element.appendChild(track)
      })

    if (source.chapters.length && typeof URL.createObjectURL === 'function') {
      const vtt = chaptersToVTT(source.chapters, source.durationSeconds)

      this.chapterUrl = URL.createObjectURL(new Blob([vtt], { type: 'text/vtt' }))

      const track = document.createElement('track')

      track.kind = 'chapters'
      track.src = this.chapterUrl
      track.default = true
      element.appendChild(track)
    }
  }

  private notifyPosition() {
    this.positionSnapshot = this.getPosition()
    this.positionListeners.forEach((listener) => listener())
  }

  private notifyBuffered() {
    this.bufferedSnapshot = this.getBufferedEnd()
    this.bufferedListeners.forEach((listener) => listener())
  }

  private startFrameLoop() {
    const { element } = this

    if (this.frameRequest !== null || !this.positionListeners.size || element.paused) {
      return
    }

    if (typeof element.requestVideoFrameCallback !== 'function') {
      return
    }

    const onFrame = () => {
      this.frameRequest = null
      this.notifyPosition()

      if (!element.paused && this.positionListeners.size) {
        this.frameRequest = element.requestVideoFrameCallback(onFrame)
      }
    }

    this.frameRequest = element.requestVideoFrameCallback(onFrame)
  }

  private stopFrameLoop() {
    if (this.frameRequest !== null && typeof this.element.cancelVideoFrameCallback === 'function') {
      this.element.cancelVideoFrameCallback(this.frameRequest)
    }

    this.frameRequest = null
  }
}
