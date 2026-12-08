import type { Video } from '../../video/video.entity'
import { decidePlayback, DecisionRequest, hdrPlays } from './decide'
import { DeviceProfile } from './device'
import { DolbyVisionFacts, mediaFactsOf, parseVideoCodecString } from './media-facts'

/*
  The files below are rows from the sample library's index (~/Videos), copied as the indexer wrote
  them, so the decisions are the ones those files will get.
*/

type StreamRow = [index: number, kind: 'video' | 'audio' | 'subtitle', codec: string, codecString: string | null, channels: number | null, language: string | null, title: string | null, isDefault: boolean, bitrate: number | null]

function indexed(row: {
  container: string, duration: number, size: number, codec: string, codecString: string | null, width: number, height: number,
  frameRate: number, bitDepth: number, hdr: string | null, bitrate: number | null, streams: StreamRow[],
}): Video {
  return {
    container: row.container,
    durationSeconds: row.duration,
    videoCodec: row.codec,
    videoCodecString: row.codecString,
    width: row.width,
    height: row.height,
    frameRate: row.frameRate,
    bitDepth: row.bitDepth,
    hdrFormat: row.hdr,
    bitrate: row.bitrate,
    file: { size: row.size },
    streams: row.streams.map(([streamIndex, kind, codec, codecString, channels, language, title, isDefault, bitrate]) => ({
      streamIndex, kind, codec, codecString, channels, language, title, isDefault, bitrate, isForced: false, isHearingImpaired: false,
    })),
  } as unknown as Video
}

const REBOOT_S01E01 = indexed({
  container: 'matroska', duration: 1421.27, size: 1441628036, codec: 'h264', codecString: 'avc1.640028', width: 1920, height: 1080,
  frameRate: 29.97, bitDepth: 8, hdr: null, bitrate: 7984091,
  streams: [[0, 'video', 'h264', 'avc1.640028', null, 'eng', null, true, 7984091], [1, 'audio', 'aac', 'mp4a.40.2', 2, 'eng', null, true, 128000], [2, 'subtitle', 'subrip', null, null, 'eng', null, true, 63]],
})

const GLADIATOR = indexed({
  container: 'matroska', duration: 10258.87, size: 14089241707, codec: 'h264', codecString: 'avc1.640029', width: 1920, height: 816,
  frameRate: 23.976, bitDepth: 8, hdr: null, bitrate: null,
  streams: [[0, 'video', 'h264', 'avc1.640029', null, 'eng', null, true, null], [1, 'audio', 'dts', 'dtsc', 6, 'eng', null, true, 1536000], [2, 'subtitle', 'subrip', null, null, 'eng', null, false, null]],
})

const AVATAR = indexed({
  container: 'matroska', duration: 10708.96, size: 48238224023, codec: 'hevc', codecString: 'hvc1.2.4.H153.90', width: 3840, height: 2160,
  frameRate: 23.976, bitDepth: 10, hdr: 'Dolby Vision', bitrate: 31529305,
  streams: [[0, 'video', 'hevc', 'hvc1.2.4.H153.90', null, null, null, true, 31529305], [1, 'audio', 'dts', 'dtsl', 6, 'eng', null, true, 3969107], [3, 'subtitle', 'pgs', null, null, 'eng', null, false, 32539]],
})
// What ffprobe says of its video stream
const AVATAR_DOLBY_VISION: DolbyVisionFacts = { profile: 8, compatibility: 1 }

const GHOST_IN_THE_SHELL = indexed({
  container: 'matroska', duration: 6415.936, size: 26841716945, codec: 'hevc', codecString: 'hvc1.2.4.L150.90', width: 3840, height: 2160,
  frameRate: 23.976, bitDepth: 10, hdr: 'HDR10', bitrate: 28628528,
  streams: [[0, 'video', 'hevc', 'hvc1.2.4.L150.90', null, 'eng', null, true, 28628528], [1, 'audio', 'truehd', 'mlpa', 8, 'eng', null, true, 4130869], [2, 'audio', 'ac3', 'ac-3', 6, 'eng', null, false, 640000]],
})

const MINDHUNTER_S02E01 = indexed({
  container: 'matroska', duration: 2929.568, size: 2162686233, codec: 'hevc', codecString: 'hvc1.2.4.L120.90', width: 1920, height: 1080,
  frameRate: 23.976, bitDepth: 10, hdr: null, bitrate: 5258786,
  streams: [[0, 'video', 'hevc', 'hvc1.2.4.L120.90', null, 'eng', null, true, 5258786], [1, 'audio', 'eac3', 'ec-3', 6, 'eng', null, true, 640000]],
})

const TWO_FAST_TWO_FURIOUS = indexed({
  container: 'matroska', duration: 6461.797, size: 15359523661, codec: 'h264', codecString: 'avc1.640028', width: 1920, height: 816,
  frameRate: 23.976, bitDepth: 8, hdr: null, bitrate: null,
  streams: [[0, 'video', 'h264', 'avc1.640028', null, 'eng', null, true, null], [1, 'audio', 'dts', 'dtsc', 6, 'eng', null, true, 1536000], [2, 'audio', 'vorbis', 'vorbis', 2, 'eng', 'Commentary', false, null]],
})

const SENNA = indexed({
  container: 'matroska', duration: 9727.136, size: 14012722640, codec: 'h264', codecString: 'avc1.640029', width: 1920, height: 1080,
  frameRate: 23.976, bitDepth: 8, hdr: null, bitrate: null,
  streams: [[0, 'video', 'h264', 'avc1.640029', null, 'eng', null, true, null], [1, 'audio', 'dts', 'dtsl', 6, 'por', null, true, null], [2, 'audio', 'ac3', 'ac-3', 2, 'eng', null, false, 192000]],
})

const BEAU_IS_AFRAID = indexed({
  container: 'matroska', duration: 10743.744, size: 9641810361, codec: 'h264', codecString: 'avc1.640028', width: 1920, height: 1040,
  frameRate: 23.976, bitDepth: 8, hdr: null, bitrate: 6409177,
  streams: [[0, 'video', 'h264', 'avc1.640028', null, 'eng', null, true, 6409177], [1, 'audio', 'eac3', 'ec-3', 6, 'eng', null, true, 768000]],
})

const SPONGEBOB_WMV = indexed({
  container: 'mp4', duration: 661.888, size: 386612926, codec: 'wmv1', codecString: null, width: 2560, height: 1440,
  frameRate: 23.976, bitDepth: 8, hdr: null, bitrate: 6000000,
  streams: [[0, 'audio', 'wmav2', null, 2, 'eng', null, false, 192016], [1, 'video', 'wmv1', null, null, 'eng', null, false, 6000000]],
})

const MR_BEAN_S01E01 = indexed({
  container: 'mp4', duration: 1510.48, size: 286589256, codec: 'h264', codecString: 'avc1.4d001e', width: 720, height: 560,
  frameRate: 25, bitDepth: 8, hdr: null, bitrate: 1287710,
  streams: [[0, 'video', 'h264', 'avc1.4d001e', null, 'eng', null, true, 1287710], [1, 'audio', 'ac3', 'ac-3', 2, 'eng', null, true, 224000]],
})

// The dev desk's Roku TV as Lane 3 describes it: no DTS (no receiver), HDR10 shown as its base layer
const ROKU: DeviceProfile = {
  client: 'roku',
  containers: ['mkv', 'mp4', 'mov', 'webm'],
  video: [
    { codec: 'h264', profiles: ['baseline', 'main', 'high'], maxLevel: 5.1 },
    { codec: 'hevc', profiles: ['main', 'main 10'], maxLevel: 5.1, maxBitDepth: 10, hdr: ['hdr10', 'hlg'] },
  ],
  audio: [{ codec: 'aac' }, { codec: 'ac3' }, { codec: 'eac3' }, { codec: 'mp3' }, { codec: 'flac' }, { codec: 'pcm' }],
}

// Chrome on this laptop: HEVC in a <video> element but not in MSE, no Dolby audio
const CHROME: DeviceProfile = {
  client: 'web',
  containers: ['mp4', 'webm', 'mkv'],
  video: [
    { codec: 'h264', profiles: ['baseline', 'main', 'high'], maxLevel: 5.2 },
    { codec: 'hevc', profiles: ['main', 'main10'] },
    { codec: 'vp9' },
    { codec: 'av1' },
  ],
  audio: [{ codec: 'aac' }, { codec: 'mp3' }, { codec: 'opus' }, { codec: 'flac' }, { codec: 'vorbis' }],
  hls: {
    video: [{ codec: 'h264' }, { codec: 'vp9' }, { codec: 'av1' }],
    audio: [{ codec: 'aac' }, { codec: 'mp3' }, { codec: 'opus' }, { codec: 'flac' }],
  },
}

const FIREFOX: DeviceProfile = {
  client: 'web',
  containers: ['mp4', 'webm'],
  video: [{ codec: 'h264' }, { codec: 'vp9' }, { codec: 'av1' }],
  audio: [{ codec: 'aac' }, { codec: 'mp3' }, { codec: 'opus' }, { codec: 'flac' }, { codec: 'vorbis' }],
}

type DecideOptions = { dolbyVision?: DolbyVisionFacts, canTranscode?: boolean, copySegments?: { maxBytes: number, maxSeconds: number } }

const decide = (video: Video, request: Partial<DecisionRequest> & { device: DeviceProfile }, options: DecideOptions = {}) => (
  decidePlayback({ ...mediaFactsOf(video, options.dolbyVision), copySegments: options.copySegments }, request, { canTranscode: options.canTranscode ?? true })
)

// What the Roku lane sends: its HLS buffer needs two segments to fit in about 45 MiB
const ROKU_WITH_LIMIT: DeviceProfile = { ...ROKU, hls: { maxSegmentBytes: 20_000_000 } }

describe('decidePlayback', () => {
  describe('direct play', () => {
    it('plays a file the client decodes in a container it takes as it is', () => {
      const decision = decide(REBOOT_S01E01, { device: ROKU })

      expect(decision.method).toBe('direct')
      expect(decision.reasons).toEqual([])
      expect(decision.reason).toBe('Direct play')
      expect(decision.audio).toMatchObject({ streamIndex: 1, action: 'copy', outputs: [] })
    })

    it('picks a playable track in the same language over a default one that would need converting', () => {
      const decision = decide(GHOST_IN_THE_SHELL, { device: ROKU })

      expect(decision.method).toBe('direct')
      expect(decision.audio?.streamIndex).toBe(2)
      expect(decision.audio?.codec).toBe('ac3')
    })

    it('shows Dolby Vision 8.1 as its HDR10 base layer on a client without Dolby Vision', () => {
      const decision = decide(AVATAR, { device: { ...ROKU, audio: [...ROKU.audio, { codec: 'dts', passthrough: true }] } }, { dolbyVision: AVATAR_DOLBY_VISION })

      expect(decision.method).toBe('direct')
      expect(decision.video).toMatchObject({ action: 'copy', hdr: 'dolbyvision' })
    })

    it('reads Roku\'s spelling of the profiles', () => {
      expect(decide(MINDHUNTER_S02E01, { device: ROKU }).method).toBe('direct')
    })
  })

  describe('remux', () => {
    it('repackages a container the client does not take', () => {
      const decision = decide(REBOOT_S01E01, { device: FIREFOX })

      expect(decision.method).toBe('remux')
      expect(decision.reasons).toEqual(['container'])
      expect(decision.audio?.outputs).toEqual([{ target: 'copy', codec: 'aac', channels: 2, bitrate: 128000 }])
      expect(decision.reason).toBe('Repackaging the MKV file for this device, without converting')
    })
  })

  describe('audio-only', () => {
    it('converts DTS to E-AC-3 5.1 and AAC stereo for Roku, keeping the video', () => {
      const decision = decide(GLADIATOR, { device: ROKU })

      expect(decision.method).toBe('audio')
      expect(decision.reasons).toEqual(['audio.codec'])
      expect(decision.video).toMatchObject({ action: 'copy', codec: 'h264' })
      expect(decision.audio).toMatchObject({ streamIndex: 1, action: 'transcode', codec: 'dts', channels: 6 })
      expect(decision.audio?.outputs).toEqual([
        { target: 'eac3', codec: 'eac3', channels: 6, bitrate: 640000 },
        { target: 'aac', codec: 'aac', channels: 2, bitrate: 192000 },
      ])
      expect(decision.reason).toBe('Converting DTS 5.1 audio to Dolby Digital Plus 5.1 and AAC stereo')
    })

    it('converts to AAC stereo alone for a client without E-AC-3', () => {
      const decision = decide(GLADIATOR, { device: CHROME })

      expect(decision.method).toBe('audio')
      expect(decision.audio?.outputs).toEqual([{ target: 'aac', codec: 'aac', channels: 2, bitrate: 192000 }])
    })

    it('makes no E-AC-3 out of a stereo source', () => {
      const decision = decide(MR_BEAN_S01E01, { device: { ...FIREFOX, audio: [...FIREFOX.audio, { codec: 'eac3' }] } })

      expect(decision.method).toBe('audio')
      expect(decision.audio?.outputs.map((output) => output.codec)).toEqual(['aac'])
    })

    it('keeps Dolby Vision video and converts the DTS-HD MA track of Avatar', () => {
      const decision = decide(AVATAR, { device: ROKU }, { dolbyVision: AVATAR_DOLBY_VISION })

      expect(decision.method).toBe('audio')
      expect(decision.video?.action).toBe('copy')
      expect(decision.audio?.outputs.map((output) => `${output.codec} ${output.channels}`)).toEqual(['eac3 6', 'aac 2'])
    })

    it('converts the track asked for, even when another one plays', () => {
      const decision = decide(GHOST_IN_THE_SHELL, { device: ROKU, audioStreamIndex: 1 })

      expect(decision.method).toBe('audio')
      expect(decision.audio).toMatchObject({ streamIndex: 1, codec: 'truehd', channels: 8 })
      expect(decision.audio?.outputs[0]).toMatchObject({ codec: 'eac3', channels: 6 })
      expect(decision.reason).toBe('Converting Dolby TrueHD 7.1 audio to Dolby Digital Plus 5.1 and AAC stereo')
    })

    it('never switches to a commentary track to avoid converting', () => {
      const decision = decide(TWO_FAST_TWO_FURIOUS, { device: CHROME })

      expect(decision.audio?.streamIndex).toBe(1)
      expect(decision.method).toBe('audio')
    })

    it('never switches language to avoid converting', () => {
      const decision = decide(SENNA, { device: ROKU })

      expect(decision.audio).toMatchObject({ streamIndex: 1, codec: 'dts' })
      expect(decision.method).toBe('audio')
    })
  })

  describe('full transcode', () => {
    it('converts video the client can\'t decode, with the audio', () => {
      const decision = decide(SPONGEBOB_WMV, { device: ROKU })

      expect(decision.method).toBe('full')
      expect(decision.reasons).toEqual(['video.codec', 'audio.codec'])
      expect(decision.video).toMatchObject({ action: 'transcode', codec: 'h264', rung: 'original', width: 1920, height: 1080, tonemap: false })
      expect(decision.audio?.outputs).toEqual([{ target: 'aac', codec: 'aac', channels: 2, bitrate: 192000 }])
      expect(decision.reason).toBe('Converting WMV1 1440p video to H.264 1080p, and WMAV2 stereo audio to AAC stereo')
    })

    it('tonemaps HDR for a client that only shows SDR, copying audio it plays', () => {
      const sdrRoku: DeviceProfile = { ...ROKU, video: ROKU.video.map((entry) => ({ ...entry, hdr: [] })) }
      const decision = decide(GHOST_IN_THE_SHELL, { device: sdrRoku })

      expect(decision.method).toBe('full')
      expect(decision.reasons).toEqual(['video.hdr'])
      expect(decision.video).toMatchObject({ action: 'transcode', tonemap: true, width: 1920, height: 1080 })
      expect(decision.audio).toMatchObject({ streamIndex: 2, action: 'copy' })
      expect(decision.reason).toBe('Converting HEVC Main 10 2160p HDR10 video to H.264 1080p SDR')
    })

    it('uses what MSE takes, not the <video> element, for HLS', () => {
      const decision = decide(MINDHUNTER_S02E01, { device: CHROME })

      expect(decision.method).toBe('full')
      expect(decision.reasons).toEqual(['video.codec', 'audio.codec'])
      expect(decision.audio?.outputs.map((output) => output.codec)).toEqual(['aac'])
    })

    it('honours a forced method', () => {
      const decision = decide(REBOOT_S01E01, { device: ROKU, force: 'full' })

      expect(decision.method).toBe('full')
      expect(decision.reasons).toEqual(['force'])
      expect(decision.audio?.action).toBe('copy')
      expect(decision.reason.startsWith('Forced: ')).toBe(true)
    })
  })

  describe('bitrate cap', () => {
    it('plays a file within the cap directly', () => {
      expect(decide(REBOOT_S01E01, { device: ROKU, maxBitrate: 20_000_000 }).method).toBe('direct')
    })

    it('brings a 36 Mb/s 4K file down to 1080p at 8 Mb/s, even though the TV decodes it', () => {
      const decision = decide(AVATAR, { device: ROKU, maxBitrate: 8_000_000 }, { dolbyVision: AVATAR_DOLBY_VISION })

      expect(decision.method).toBe('full')
      expect(decision.reasons).toEqual(['audio.codec', 'bitrate'])
      expect(decision.video).toMatchObject({ rung: '1080p', width: 1920, height: 1080, maxrate: 8_000_000 - 192_000, tonemap: true })
      expect(decision.audio?.outputs.map((output) => output.bitrate)).toEqual([192_000, 128_000])
      expect(decision.bitrate).toBeLessThanOrEqual(8_000_000)
      expect(decision.reason).toBe('Reducing HEVC Main 10 2160p Dolby Vision video to H.264 1080p SDR at 8 Mb/s for the connection (the file is 36 Mb/s), and DTS 5.1 audio to Dolby Digital Plus 5.1 and AAC stereo')
    })

    it.each([
      [5_000_000, '720p', 1280, 720],
      [2_000_000, '480p', 854, 480],
      [1_000_000, '360p', 640, 360],
    ])('at %d b/s takes the %s rung', (maxBitrate, rung, width, height) => {
      const decision = decide(AVATAR, { device: ROKU, maxBitrate }, { dolbyVision: AVATAR_DOLBY_VISION })

      expect(decision.video).toMatchObject({ rung, width, height })
      expect(decision.bitrate).toBeLessThanOrEqual(maxBitrate)
    })

    it('keeps the aspect ratio inside a rung', () => {
      expect(decide(GLADIATOR, { device: ROKU, maxBitrate: 2_000_000 }).video).toMatchObject({ rung: '480p', width: 854, height: 362 })
    })

    it('goes below the lowest rung down to a floor', () => {
      const decision = decide(AVATAR, { device: ROKU, maxBitrate: 400_000 }, { dolbyVision: AVATAR_DOLBY_VISION })

      expect(decision.video).toMatchObject({ rung: '360p', maxrate: 300_000 })
    })

    it('copies light audio the client plays and gives the rest to the video', () => {
      const decision = decide(REBOOT_S01E01, { device: ROKU, maxBitrate: 8_000_000 })

      expect(decision.method).toBe('full')
      expect(decision.reasons).toEqual(['bitrate'])
      expect(decision.audio).toMatchObject({ action: 'copy', outputs: [{ codec: 'aac', bitrate: 128000 }] })
      expect(decision.video).toMatchObject({ rung: '1080p', maxrate: 8_000_000 - 128_000 })
      expect(decision.reason).toBe('Reducing H.264 1080p video to 8 Mb/s for the connection (the file is 8.1 Mb/s)')
    })

    it('converts only the audio when that is enough to fit', () => {
      const decision = decide(BEAU_IS_AFRAID, { device: ROKU, maxBitrate: 7_000_000 })

      expect(decision.method).toBe('audio')
      expect(decision.reasons).toEqual(['bitrate'])
      expect(decision.audio?.outputs.map((output) => output.bitrate)).toEqual([192_000, 128_000])
      expect(decision.reason).toBe('Converting Dolby Digital Plus 5.1 audio to Dolby Digital Plus 5.1 and AAC stereo to fit the connection')
    })
  })

  describe('segment size', () => {
    // Avatar's GOPs are 10.4 s and longer, so copied it comes in segments of about 26 MB and up
    const AVATAR_SEGMENTS = { maxBytes: 33_500_000, maxSeconds: 16.4 }

    it('converts a video whose copied segments would be larger than the client buffers', () => {
      const decision = decide(AVATAR, { device: ROKU_WITH_LIMIT }, { dolbyVision: AVATAR_DOLBY_VISION, copySegments: AVATAR_SEGMENTS })

      expect(decision.method).toBe('full')
      expect(decision.reasons).toEqual(['audio.codec', 'segment.size'])
      expect(decision.video).toMatchObject({ action: 'transcode', rung: 'original', width: 1920, height: 1080, tonemap: true })
      expect(decision.reason).toBe('Converting HEVC Main 10 2160p Dolby Vision video to H.264 1080p SDR, as copied it would come in segments of up to 34 MB, more than the 20 MB this device takes; and DTS 5.1 audio to Dolby Digital Plus 5.1 and AAC stereo')
    })

    it('copies a video whose segments fit', () => {
      expect(decide(AVATAR, { device: ROKU_WITH_LIMIT }, { dolbyVision: AVATAR_DOLBY_VISION, copySegments: { maxBytes: 15_000_000, maxSeconds: 6 } }).method).toBe('audio')
    })

    it('applies only to clients that state a limit', () => {
      expect(decide(AVATAR, { device: ROKU }, { dolbyVision: AVATAR_DOLBY_VISION, copySegments: AVATAR_SEGMENTS }).method).toBe('audio')
    })

    it('leaves direct play alone, which has no segments', () => {
      const withDts: DeviceProfile = { ...ROKU_WITH_LIMIT, audio: [...ROKU.audio, { codec: 'dts', passthrough: true }] }

      expect(decide(AVATAR, { device: withDts }, { dolbyVision: AVATAR_DOLBY_VISION, copySegments: AVATAR_SEGMENTS }).method).toBe('direct')
    })

    it('stops a remux too', () => {
      const decision = decide(GHOST_IN_THE_SHELL, { device: { ...ROKU_WITH_LIMIT, containers: ['mp4'] } }, { copySegments: { maxBytes: 30_000_000, maxSeconds: 10.4 } })

      expect(decision.method).toBe('full')
      expect(decision.reasons).toEqual(['container', 'segment.size'])
    })

    it('gives way to a forced method', () => {
      expect(decide(AVATAR, { device: ROKU_WITH_LIMIT, force: 'audio' }, { copySegments: AVATAR_SEGMENTS }).method).toBe('audio')
    })
  })

  describe('without FFmpeg', () => {
    it('says the file needs converting and the server can\'t, instead of failing', () => {
      const decision = decide(GLADIATOR, { device: ROKU }, { canTranscode: false })

      expect(decision.method).toBe('none')
      expect(decision.reasons).toEqual(['audio.codec', 'transcode.unavailable'])
      expect(decision.reason).toBe('This file needs converting (DTS 5.1 audio), and this server can\'t convert video: FFmpeg isn\'t installed')
    })

    it('still plays directly what plays directly', () => {
      expect(decide(REBOOT_S01E01, { device: ROKU }, { canTranscode: false }).method).toBe('direct')
    })
  })
})

describe('hdrPlays', () => {
  it.each([
    [{ profile: 8, compatibility: 1 }, ['hdr10'], true],
    [{ profile: 8, compatibility: 1 }, ['hlg'], false],
    [{ profile: 8, compatibility: 4 }, ['hlg'], true],
    [{ profile: 8, compatibility: 2 }, [], true],
    [{ profile: 7, compatibility: 6 }, ['hdr10'], true],
    [{ profile: 5, compatibility: 0 }, ['hdr10', 'hlg'], false],
    [{ profile: 5, compatibility: 0 }, ['dolbyvision'], true],
  ] as const)('Dolby Vision %o on %o: %s', (dolbyVision, formats, plays) => {
    expect(hdrPlays({ hdr: 'dolbyvision', dolbyVision }, [...formats])).toBe(plays)
  })
})

describe('parseVideoCodecString', () => {
  it.each([
    ['avc1.640029', { profile: 'high', level: 4.1 }],
    ['avc1.4d001e', { profile: 'main', level: 3 }],
    ['avc1.42c00d', { profile: 'baseline', level: 1.3 }],
    ['hvc1.2.4.L153.90', { profile: 'main10', level: 5.1 }],
    ['hvc1.2.4.H153.90', { profile: 'main10', level: 5.1 }],
    ['hvc1.1.6.L120.90', { profile: 'main', level: 4 }],
    ['av01.0.13M.10', { profile: 'main', level: 5.1, bitDepth: 10 }],
    ['vp09.02.41.10', { profile: '2', level: 4.1, bitDepth: 10 }],
    ['dvh1.05.06', { profile: 'main10', bitDepth: 10 }],
  ])('%s', (codecString, expected) => {
    expect(parseVideoCodecString(codecString)).toEqual(expected)
  })
})
