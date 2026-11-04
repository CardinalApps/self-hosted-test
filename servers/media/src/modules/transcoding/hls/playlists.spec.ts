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
    audioCodecString: 'ec-3',
    audioChannels: 6,
    audioLanguage: 'eng',
    audioName: 'eng · eac3 · 6ch',
    bandwidth: 54_000_000,
  })

  test('declares the audio as its own rendition, which Roku needs for fMP4', () => {
    expect(master).toContain('#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="audio",NAME="eng · eac3 · 6ch",LANGUAGE="eng",DEFAULT=YES,AUTOSELECT=YES,CHANNELS="6",URI="audio.m3u8"')
  })

  test('describes the variant so a player can rule it out before fetching media', () => {
    expect(master).toContain('BANDWIDTH=54000000,CODECS="hvc1.2.4.H153.90,ec-3",SUPPLEMENTAL-CODECS="dvh1.08.06/db1p",RESOLUTION=3840x2160,FRAME-RATE=23.976,VIDEO-RANGE=PQ,AUDIO="audio"')
    expect(master.trim().split('\n').pop()).toBe('video.m3u8')
  })
})

describe('mediaPlaylist', () => {
  const playlist = mediaPlaylist(keyframePlan([0, 6.006, 12.012], 15), 'audio')

  test('is a complete VOD playlist from the start', () => {
    expect(playlist).toContain('#EXT-X-PLAYLIST-TYPE:VOD')
    expect(playlist).toContain('#EXT-X-TARGETDURATION:6')
    expect(playlist.trim().endsWith('#EXT-X-ENDLIST')).toBe(true)
  })

  test('uses relative URIs, so the session id in the playlist URL carries over to every request', () => {
    expect(playlist).toContain('#EXT-X-MAP:URI="audio/init.mp4"')
    expect(playlist).toContain('#EXTINF:6.006,\naudio/0.m4s\n#EXTINF:6.006,\naudio/1.m4s\n#EXTINF:2.988,\naudio/2.m4s')
  })
})
