import { describe, it, expect, afterEach, vi } from 'vitest'

import { probeCanPlay, isMatroska } from './canPlay'

// jsdom's element answers '' to everything, so every case here stubs the answer it wants
const stubCanPlayType = (answers: Record<string, string>) => {
  vi.spyOn(HTMLMediaElement.prototype, 'canPlayType').mockImplementation(
    (type: string) => (answers[type] ?? '') as CanPlayTypeResult,
  )
}

const stubUserAgent = (userAgent: string) => {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent)
}

const CHROME = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'
const FIREFOX = 'Mozilla/5.0 (X11; Linux x86_64; rv:130.0) Gecko/20100101 Firefox/130.0'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('probeCanPlay', () => {
  it('asks with the codec string when there is one', () => {
    stubCanPlayType({ 'video/mp4; codecs="avc1.640028,mp4a.40.2"': 'probably' })

    expect(probeCanPlay({ mimeType: 'video/mp4', codecString: 'avc1.640028,mp4a.40.2' })).toBe('probably')
  })

  it('asks with the bare mime type when there is not', () => {
    stubCanPlayType({ 'video/mp4': 'maybe' })

    expect(probeCanPlay({ mimeType: 'video/mp4' })).toBe('maybe')
  })

  it('calls an undecodable codec unplayable', () => {
    stubCanPlayType({})

    expect(probeCanPlay({ mimeType: 'video/mp4', codecString: 'dts' })).toBe('no')
  })

  // Chromium plays Matroska and still answers '' for it, which is the one lie the gate has to know
  it('trusts Chromium with Matroska', () => {
    stubCanPlayType({})
    stubUserAgent(CHROME)

    expect(probeCanPlay({ mimeType: 'video/x-matroska' })).toBe('probably')
  })

  it('does not trust anything else with Matroska', () => {
    stubCanPlayType({})
    stubUserAgent(FIREFOX)

    expect(probeCanPlay({ mimeType: 'video/x-matroska' })).toBe('no')
  })

  it('checks a Matroska codec list against the containers Chromium will answer about', () => {
    stubCanPlayType({ 'video/mp4; codecs="avc1.640028"': 'probably' })
    stubUserAgent(CHROME)

    expect(probeCanPlay({ mimeType: 'video/x-matroska', codecString: 'avc1.640028' })).toBe('probably')
    expect(probeCanPlay({ mimeType: 'video/x-matroska', codecString: 'dts' })).toBe('no')
  })

  it('has nothing to say about a source with no mime type', () => {
    expect(probeCanPlay({ mimeType: '' })).toBe('no')
  })
})

describe('isMatroska', () => {
  it('recognises the spellings that turn up in the wild', () => {
    expect(isMatroska('video/x-matroska')).toBe(true)
    expect(isMatroska('VIDEO/MATROSKA')).toBe(true)
    expect(isMatroska('video/mp4')).toBe(false)
    expect(isMatroska(undefined)).toBe(false)
  })
})
