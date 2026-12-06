import { describe, expect, it } from 'vitest'

import { profileFrom } from './deviceProfile'

// A bare type (`video/mp4`) answers only for itself; anything else is a codec, found inside the question.
const answering = (...known: string[]) => (type: string) => known.some((each) => (each.includes('/') ? type === each : type.includes(each)))

describe('profileFrom', () => {
  it('lists what the element plays as a file and what Media Source Extensions takes for HLS', () => {
    const profile = profileFrom({
      file: answering('video/mp4', 'video/webm', 'avc1', 'vp09.00', 'vp8', 'mp4a', 'audio/mpeg', 'opus'),
      hls: answering('avc1', 'mp4a'),
      hdr: false,
      matroska: true,
    })

    expect(profile.client).toBe('web')
    expect(profile.containers).toEqual(['mp4', 'webm', 'mkv'])
    expect(profile.video).toEqual([
      { codec: 'h264', profiles: ['baseline', 'main', 'high'], maxBitDepth: 8 },
      { codec: 'vp9', maxBitDepth: 8 },
      { codec: 'vp8', maxBitDepth: 8 },
    ])
    expect(profile.audio).toEqual([{ codec: 'aac' }, { codec: 'mp3' }, { codec: 'opus' }])
    expect(profile.hls).toEqual({
      video: [{ codec: 'h264', profiles: ['baseline', 'main', 'high'], maxBitDepth: 8 }],
      audio: [{ codec: 'aac' }],
    })
  })

  it('raises the bit depth and adds the 10-bit profile where the 10-bit question is answered', () => {
    const profile = profileFrom({ file: answering('hvc1', 'av01'), hls: answering('hvc1.1'), hdr: false, matroska: false })

    expect(profile.video).toEqual([
      { codec: 'hevc', profiles: ['main', 'main10'], maxBitDepth: 10 },
      { codec: 'av1', maxBitDepth: 10 },
    ])
    expect(profile.hls.video).toEqual([{ codec: 'hevc', profiles: ['main'], maxBitDepth: 8 }])
    expect(profile.containers).toEqual([])
  })

  it('claims HDR only for 10-bit codecs on a display that shows it', () => {
    const profile = profileFrom({ file: answering('avc1', 'hvc1'), hls: () => false, hdr: true, matroska: false })

    expect(profile.video.find((entry) => entry.codec === 'h264')?.hdr).toBeUndefined()
    expect(profile.video.find((entry) => entry.codec === 'hevc')?.hdr).toEqual(['hdr10', 'hlg'])
  })

  it('leaves Matroska out where the browser is not Chromium and does not claim it', () => {
    expect(profileFrom({ file: answering('video/mp4'), hls: () => false, hdr: false, matroska: false }).containers).toEqual(['mp4'])
  })
})
