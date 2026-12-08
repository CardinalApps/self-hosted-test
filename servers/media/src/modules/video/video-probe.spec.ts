import { describe, test, expect, beforeAll } from '@jest/globals'
import * as path from 'path'

import { VideoProbeService } from './video-probe.service'
import { HeaderProbeProvider, parsePlist } from './providers/header-probe.provider'
import { FfprobeProbeProvider } from './providers/ffprobe-probe.provider'
import { ProbeProvider, VideoProbeResult } from './types'

const fixtures = path.join(__dirname, '../../../tests/fixtures/video')

// The header readers alone, whether or not this machine has ffprobe
const service = new VideoProbeService([new HeaderProbeProvider()])

function probe(name: string): Promise<VideoProbeResult> {
  return service.probe(path.join(fixtures, name))
}

describe('VideoProbeService provider selection', () => {
  test('supports every phase-1 container', () => {
    for (const extension of ['mkv', 'mp4', 'm4v', 'mov', 'webm']) {
      expect(service.supports(`.${extension}`)).toBe(true)
      expect(service.supports(`/library/Movie (2020)/Movie.${extension}`)).toBe(true)
    }
  })

  test('leaves the legacy containers to ffprobe', () => {
    for (const extension of ['avi', 'wmv', 'ts', 'm2ts', 'flv', 'mpg', 'vob']) {
      expect(service.supports(`.${extension}`)).toBe(false)
      expect(new FfprobeProbeProvider(new HeaderProbeProvider()).supports(`.${extension}`)).toBe(true)
    }
  })

  test('names the provider and version an indexer stamps on the row', async () => {
    const provider = await service.providerFor('.mkv')

    expect(provider.name).toBe('header')
    expect(provider.version).toBe(1)
  })

  test('refuses a file no provider supports', async () => {
    await expect(service.probe('/library/Movie.avi')).rejects.toThrow()
  })
})

describe('VideoProbeService with more than one provider', () => {
  const header = new HeaderProbeProvider()

  // A stand-in for ffprobe that can be switched off or made to fail
  function fakeFfprobe({ available = true, fails = false } = {}): ProbeProvider {
    return {
      name: 'ffprobe',
      version: 7,
      supports: (extension) => header.supports(extension),
      isAvailable: async () => available,
      probe: async (absolutePath) => {
        if (fails) {
          throw new Error('ffprobe exploded')
        }

        return { ...(await header.probe(absolutePath)), provider: 'ffprobe', providerVersion: 7 }
      },
    }
  }

  test('prefers the first provider that is available', async () => {
    const both = new VideoProbeService([fakeFfprobe(), header])

    expect((await both.providerFor('.mkv')).name).toBe('ffprobe')
    expect((await both.probe(path.join(fixtures, 'tagged.mkv'))).provider).toBe('ffprobe')
  })

  test('skips a provider that is not available on this machine', async () => {
    const withoutFfprobe = new VideoProbeService([fakeFfprobe({ available: false }), header])

    expect((await withoutFfprobe.providerFor('.mkv')).name).toBe('header')
    expect((await withoutFfprobe.probe(path.join(fixtures, 'tagged.mkv'))).provider).toBe('header')
  })

  test('reaches ffprobe for a container only ffprobe reads', async () => {
    const ffprobeOnly: ProbeProvider = { ...fakeFfprobe(), supports: () => true, probe: async () => ({ provider: 'ffprobe' }) as VideoProbeResult }
    const both = new VideoProbeService([ffprobeOnly, header])

    expect((await both.providerFor('.avi')).name).toBe('ffprobe')
    expect((await both.probe('/library/Movie.avi')).provider).toBe('ffprobe')
  })

    test('falls back to the next provider when one fails on a file', async () => {
    const failing = new VideoProbeService([fakeFfprobe({ fails: true }), header])

    expect((await failing.probe(path.join(fixtures, 'tagged.mkv'))).provider).toBe('header')
  })

  test('hands out a provider by name even when it is unavailable', () => {
    const withoutFfprobe = new VideoProbeService([fakeFfprobe({ available: false }), header])

    expect(withoutFfprobe.provider('ffprobe').name).toBe('ffprobe')
    expect(withoutFfprobe.provider('header')).toBe(header)
  })
})

describe('VideoProbeService on a Matroska file', () => {
  let result: VideoProbeResult

  beforeAll(async () => {
    result = await probe('tagged.mkv')
  })

  test('reports the container, duration and picture size', () => {
    expect(result.container).toBe('matroska')
    expect(result.durationSeconds).toBeCloseTo(1.5, 2)
    expect(result.width).toBe(128)
    expect(result.height).toBe(96)
    expect(result.rotation).toBe(0)
  })

  test('derives the frame rate from DefaultDuration', () => {
    expect(result.frameRate).toBe(10)
  })

  test('normalizes every stream to its codec name and kind', () => {
    expect(result.streams.map((stream) => [stream.kind, stream.codec])).toEqual([
      ['video', 'h264'],
      ['audio', 'aac'],
      ['subtitle', 'subrip'],
    ])

    expect(result.streams[1].language).toBe('eng')
    expect(result.streams[1].title).toBe('English Stereo')
    expect(result.streams[2].isForced).toBe(true)
  })

  test('flattens tags with the matroska target level in the key', () => {
    expect(result.tags['movie:IMDB']).toBe('tt1234567')
    expect(result.tags['movie:GENRE']).toBe('Testing')
    expect(result.tags.title).toBe('Fixture Movie')
  })

  test('returns the attached cover as embedded artwork', () => {
    expect(result.embeddedArtwork).toHaveLength(1)
    expect(result.embeddedArtwork[0].mime).toBe('image/jpeg')
    expect(result.embeddedArtwork[0].name).toBe('cover.jpg')
    expect(result.embeddedArtwork[0].data.length).toBeGreaterThan(0)
  })

  test('stamps the provider and its version', () => {
    expect(result.provider).toBe('header')
    expect(result.providerVersion).toBe(1)
  })
})

describe('VideoProbeService on an MP4 file', () => {
  let result: VideoProbeResult

  beforeAll(async () => {
    result = await probe('itunes.mp4')
  })

  test('reports the container and the technical facts from the track reader', () => {
    expect(result.container).toBe('mp4')
    expect(result.durationSeconds).toBeCloseTo(1, 1)
    expect(result.width).toBe(128)
    expect(result.height).toBe(96)
  })

  test('keeps iTunes atoms under their own atom names', () => {
    expect(result.tags['©nam']).toBe('Fixture Episode')
    expect(result.tags.tvsh).toBe('Fixture Show')
    expect(result.tags.tvsn).toBe(2)
    expect(result.tags.tves).toBe(5)
    expect(result.tags.stik).toBe(10)
    expect(result.tags['©day']).toBe('2021-05-04')
    expect(result.tags['©gen']).toBe('Comedy')
    expect(result.tags.desc).toBe('A short description')
  })

  test('marks the first audio track as the default, which MP4 cannot say itself', () => {
    const audio = result.streams.filter((stream) => stream.kind === 'audio')

    expect(audio).toHaveLength(1)
    expect(audio[0].isDefault).toBe(true)
    expect(audio[0].codecString).toBe('mp4a.40.2')
  })

  test('carries a codec string for the browser playability gate', () => {
    expect(result.streams[0].codecString).toMatch(/^avc1\./)
  })

  test('returns the covr picture as embedded artwork', () => {
    expect(result.embeddedArtwork).toHaveLength(1)
    expect(result.embeddedArtwork[0].mime).toBe('image/jpeg')
    expect(result.embeddedArtwork[0].data.length).toBeGreaterThan(0)
  })
})

describe('VideoProbeService on the remaining containers', () => {
  test('reads a webm', async () => {
    const result = await probe('tagged.webm')

    expect(result.container).toBe('webm')
    expect(result.streams.map((stream) => stream.codec)).toEqual(['vp9', 'opus'])
    expect(result.tags.title).toBe('Fixture Webm')
  })

  test('reads a quicktime file and its rotation', async () => {
    const result = await probe('rotated.mov')

    expect(result.container).toBe('quicktime')
    expect(result.rotation).toBe(90)
  })

  test('reads a video-only mp4, which music-metadata gives no duration for', async () => {
    const result = await probe('video-only.mp4')

    expect(result.durationSeconds).toBeCloseTo(1, 1)
    expect(result.streams).toHaveLength(1)
    expect(result.embeddedArtwork).toEqual([])
  })

  test('reads mp4 chapters', async () => {
    const result = await probe('chapters.mp4')

    expect(result.chapters).toEqual([
      { index: 0, startMs: 0, title: 'Opening' },
      { index: 1, startMs: 400, title: 'Finale' },
    ])
    expect(result.streams.map((stream) => stream.kind)).toEqual(['video', 'audio'])
  })

  test('leaves the frame rate unset for mp4, which states none in its header', async () => {
    expect((await probe('chapters.mp4')).frameRate).toBeUndefined()
  })

  test('reads an mp4 whose moov trails mdat', async () => {
    const result = await probe('trailing-moov.mp4')

    expect(result.container).toBe('mp4')
    expect(result.streams.map((stream) => stream.kind)).toEqual(['video', 'audio'])
  })

  test('builds an HEVC codec string with the constraint bytes that follow the compatibility flags', async () => {
    const result = await probe('hdr10.mp4')

    expect(result.streams[0].codecString).toBe('hvc1.2.4.L30.90')
  })

  test('decides the container from the header, not the extension', async () => {
    // rotated.mov carries the qt major brand; tagged.mkv is EBML whatever it is named
    expect((await probe('rotated.mov')).container).toBe('quicktime')
    expect((await probe('tagged.mkv')).container).toBe('matroska')
  })
})

describe('parsePlist', () => {
  test('pulls flat values and name lists out of an iTunMOVI plist', () => {
    const plist = `<?xml version="1.0"?><plist version="1.0"><dict>
      <key>studio</key><string>Cardinal Pictures</string>
      <key>cast</key><array>
        <dict><key>name</key><string>First Actor</string></dict>
        <dict><key>name</key><string>Second Actor</string></dict>
      </array>
    </dict></plist>`

    expect(parsePlist(plist)).toEqual({
      'iTunMOVI.studio': 'Cardinal Pictures',
      'iTunMOVI.cast': 'First Actor; Second Actor',
    })
  })

  test('returns nothing for a plist with no readable keys', () => {
    expect(parsePlist('<plist><dict></dict></plist>')).toEqual({})
  })
})
