import { describe, test, expect } from '@jest/globals'

import { masterPlaylist, mediaPlaylist } from './playlists'
import { keyframePlan } from './segment-plan'

describe('masterPlaylist', () => {
  const master = masterPlaylist({
    videoCodecString: 'hvc1.2.4.H153.90',
    supplementalCodecs: 'dvh1.08.06/db1p',
    videoRange: 'PQ',
    width: 3840,
    height: 2160,
    frameRate: 24000 / 1001,
    videoBandwidth: 47_300_000,
    audio: [
      { track: 'audio-0', codecString: 'ec-3', channels: 6, language: 'eng', name: 'English (Dolby Digital Plus 5.1)', isDefault: true, bandwidth: 640_000 },
      { track: 'audio-1', codecString: 'mp4a.40.2', channels: 2, language: 'eng', name: 'English (AAC stereo)', isDefault: false, bandwidth: 192_000 },
    ],
  })

  test('declares each audio rendition in one group, which Roku needs for fMP4', () => {
    expect(master).toContain('#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="audio",NAME="English (Dolby Digital Plus 5.1)",LANGUAGE="eng",DEFAULT=YES,AUTOSELECT=YES,CHANNELS="6",URI="audio-0.m3u8"')
    expect(master).toContain('#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="audio",NAME="English (AAC stereo)",LANGUAGE="eng",DEFAULT=NO,AUTOSELECT=YES,CHANNELS="2",URI="audio-1.m3u8"')
  })

  test('describes the variant so a player can rule it out before fetching media', () => {
    expect(master).toContain('BANDWIDTH=47940000,CODECS="hvc1.2.4.H153.90,ec-3,mp4a.40.2",SUPPLEMENTAL-CODECS="dvh1.08.06/db1p",RESOLUTION=3840x2160,FRAME-RATE=23.976,VIDEO-RANGE=PQ,AUDIO="audio"')
    expect(master.trim().split('\n').pop()).toBe('video.m3u8')
  })

  test('has no audio group for a file without audio', () => {
    const silent = masterPlaylist({ videoCodecString: 'avc1.640029', videoRange: 'SDR', videoBandwidth: 8_000_000, audio: [] })

    expect(silent).not.toContain('EXT-X-MEDIA')
    expect(silent).toContain('#EXT-X-STREAM-INF:BANDWIDTH=8000000,CODECS="avc1.640029",VIDEO-RANGE=SDR\n')
  })
})

describe('mediaPlaylist', () => {
  const playlist = mediaPlaylist(keyframePlan([0, 6.006, 12.012], 15), 'audio-1')

  test('is a complete VOD playlist from the start', () => {
    expect(playlist).toContain('#EXT-X-PLAYLIST-TYPE:VOD')
    expect(playlist).toContain('#EXT-X-TARGETDURATION:6')
    expect(playlist.trim().endsWith('#EXT-X-ENDLIST')).toBe(true)
  })

  test('uses relative URIs, so the session id in the playlist URL carries over to every request', () => {
    expect(playlist).toContain('#EXT-X-MAP:URI="audio-1/init.mp4"')
    expect(playlist).toContain('#EXTINF:6.006,\naudio-1/0.m4s\n#EXTINF:6.006,\naudio-1/1.m4s\n#EXTINF:2.988,\naudio-1/2.m4s')
  })
})
