import { nearestMp3Bitrate } from './transcoding.service'

describe('TranscodingService', () => {
  describe('nearestMp3Bitrate()', () => {
    it.each([32, 64, 128, 192, 256, 320])('keeps the standard bitrate %i', (kbps) => {
      expect(nearestMp3Bitrate(kbps)).toBe(kbps)
    })

    it.each([[33, 32], [100, 96], [105, 112], [300, 320], [140, 128], [150, 160]])(
      'snaps %i to %i, the CBR bitrate LAME actually encodes at',
      (kbps, expected) => {
        expect(nearestMp3Bitrate(kbps)).toBe(expected)
      },
    )
  })
})
