import { plainToInstance } from 'class-transformer'
import { validateSync } from 'class-validator'

import { StreamMusicTrackQueryDto } from './StreamMusicTrackQuery.dto'

// Mirrors the global ValidationPipe: express hands every query value over as a string
const parse = (query: Record<string, unknown>) => {
  const dto = plainToInstance(StreamMusicTrackQueryDto, query)
  return { dto, errors: validateSync(dto, { whitelist: true }) }
}

describe('StreamMusicTrackQueryDto', () => {
  describe('transcode', () => {
    it('is off when absent', () => {
      const { dto, errors } = parse({})
      expect(errors).toEqual([])
      expect(dto.transcode).toBe(false)
    })

    it('is on for a bare ?transcode, which the first-party player sends', () => {
      const { dto, errors } = parse({ transcode: '' })
      expect(errors).toEqual([])
      expect(dto.transcode).toBe(true)
    })

    it.each(['true', 'TRUE', '1'])('is on for %p', (value) => {
      const { dto, errors } = parse({ transcode: value })
      expect(errors).toEqual([])
      expect(dto.transcode).toBe(true)
    })

    it.each(['false', 'False', '0'])('is off for %p', (value) => {
      const { dto, errors } = parse({ transcode: value })
      expect(errors).toEqual([])
      expect(dto.transcode).toBe(false)
    })

    it.each(['yes', 'no', '2', 'on', ' ', 'null'])('rejects %p', (value) => {
      const { errors } = parse({ transcode: value })
      expect(errors.map((error) => error.property)).toEqual(['transcode'])
    })

    it('rejects a repeated parameter', () => {
      const { errors } = parse({ transcode: ['true', 'false'] })
      expect(errors.map((error) => error.property)).toEqual(['transcode'])
    })
  })

  describe('bitrate', () => {
    it('defaults to 320', () => {
      const { dto, errors } = parse({ transcode: '' })
      expect(errors).toEqual([])
      expect(dto.bitrate).toBe(320)
    })

    it.each([['32', 32], ['128', 128], ['320', 320]])('accepts %p', (value, expected) => {
      const { dto, errors } = parse({ bitrate: value })
      expect(errors).toEqual([])
      expect(dto.bitrate).toBe(expected)
    })

    it.each(['31', '321', '0', '-128', '128.5', 'abc', '', 'NaN', 'Infinity'])('rejects %p', (value) => {
      const { errors } = parse({ bitrate: value })
      expect(errors.map((error) => error.property)).toEqual(['bitrate'])
    })
  })
})
