import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import * as request from 'supertest'
import { spawnSync } from 'child_process'
import { PassThrough } from 'stream'
import { getRepositoryToken } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import { v4 as uuid } from 'uuid'

import { createTestApp, destroyTestApp, TestApp } from '../../helpers/create-app'
import { loginAsGuest } from '../../helpers/guest'
import { File } from '../../../src/modules/indexing/entities/file.entity'
import { MusicTrack } from '../../../src/modules/music-track/music-track.entity'
import { TranscodingService } from '../../../src/modules/transcoding/transcoding.service'

let testApp: TestApp
let authToken: string
let scratchDir: string

// Distinct bytes, so a wrong offset shows up as wrong content rather than just a wrong length
const SOURCE_BYTES = Buffer.from(Array.from({ length: 1000 }, (_, i) => i % 251))

// 10 seconds at the default 320 kbps is 40,000 bytes a second
const DURATION = 10
const BYTES_PER_SECOND_320 = 40000
const TRANSCODED_TOTAL_320 = DURATION * BYTES_PER_SECOND_320

let flacTrackId: string
let mp3TrackId: string
let flacPath: string
let transcodeSpy: jest.SpyInstance

// Seeds a file row and a track pointing at a scratch file with the given extension
const seedTrack = async (extension: string, mimeType: string | null): Promise<[string, string]> => {
  const absolutePath = path.join(scratchDir, `track.${extension}`)
  fs.writeFileSync(absolutePath, SOURCE_BYTES)

  const files: Repository<File> = testApp.moduleRef.get(getRepositoryToken(File))
  const tracks: Repository<MusicTrack> = testApp.moduleRef.get(getRepositoryToken(MusicTrack))

  const file = await files.save({
    fileId: uuid(),
    absolutePath,
    relativePath: `track.${extension}`,
    extension,
    mimeType,
    app: 'music',
    mediaType: 'music',
    size: SOURCE_BYTES.length,
    lastSeen: new Date(),
  } as Partial<File>)

  const track = await tracks.save({ title: `Stream ${extension}`, duration: DURATION, file } as Partial<MusicTrack>)

  return [(await tracks.findOne({ where: { id: track.id } })).musicTrackId, absolutePath]
}

// Stands in for FFmpeg: emits as many bytes as a real CBR encode from the seek point would
const fakeTranscode = (_inputPath: string, bitrate: number, startSeconds: number) => {
  const bytes = Math.ceil((DURATION - startSeconds) * bitrate * 1000 / 8)
  const output = new PassThrough()
  output.end(Buffer.alloc(bytes, 7))
  return output
}

beforeAll(async () => {
  testApp = await createTestApp()
  scratchDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cardinal-stream-test-'))
  authToken = await loginAsGuest(testApp)

  ;[flacTrackId, flacPath] = await seedTrack('flac', 'audio/x-flac')
  ;[mp3TrackId] = await seedTrack('mp3', 'audio/mpeg')
}, 90000)

beforeEach(() => {
  transcodeSpy = jest
    .spyOn(testApp.moduleRef.get(TranscodingService), 'transcodeAudioToMp3')
    .mockImplementation(fakeTranscode)
})

afterEach(() => {
  transcodeSpy.mockRestore()
})

afterAll(async () => {
  await destroyTestApp(testApp)
  fs.rmSync(scratchDir, { recursive: true, force: true })
})

const stream = (id: string, query: string, range?: string) => {
  const req = request(testApp.app.getHttpServer())
    .get(`/api/v1/music/stream/${id}${query}`)
    .set('Authorization', `Bearer ${authToken}`)
    .buffer(true)
    .parse((res, callback) => {
      const chunks: Buffer[] = []
      res.on('data', (chunk) => chunks.push(chunk))
      res.on('end', () => callback(null, Buffer.concat(chunks)))
    })

  return range ? req.set('Range', range) : req
}

describe('GET /api/v1/music/stream/:id', () => {
  describe('direct stream', () => {
    it('sends the whole file with its real content type', async () => {
      const res = await stream(flacTrackId, '').expect(200)

      expect(res.headers['content-type']).toBe('audio/flac')
      expect(res.headers['accept-ranges']).toBe('bytes')
      expect(Number(res.headers['content-length'])).toBe(SOURCE_BYTES.length)
      expect(Buffer.compare(res.body, SOURCE_BYTES)).toBe(0)
      expect(transcodeSpy).not.toHaveBeenCalled()
    })

    it.each(['?transcode=false', '?transcode=0'])('does not transcode for %s', async (query) => {
      const res = await stream(flacTrackId, query).expect(200)

      expect(res.headers['content-type']).toBe('audio/flac')
      expect(transcodeSpy).not.toHaveBeenCalled()
    })

    it('serves a bounded range', async () => {
      const res = await stream(flacTrackId, '', 'bytes=100-199').expect(206)

      expect(res.headers['content-type']).toBe('audio/flac')
      expect(res.headers['content-range']).toBe(`bytes 100-199/${SOURCE_BYTES.length}`)
      expect(Number(res.headers['content-length'])).toBe(100)
      expect(Buffer.compare(res.body, SOURCE_BYTES.subarray(100, 200))).toBe(0)
    })

    it('serves an open-ended range', async () => {
      const res = await stream(flacTrackId, '', 'bytes=900-').expect(206)

      expect(res.headers['content-range']).toBe(`bytes 900-999/${SOURCE_BYTES.length}`)
      expect(Buffer.compare(res.body, SOURCE_BYTES.subarray(900))).toBe(0)
    })

    it('serves a suffix range', async () => {
      const res = await stream(flacTrackId, '', 'bytes=-50').expect(206)

      expect(res.headers['content-range']).toBe(`bytes 950-999/${SOURCE_BYTES.length}`)
      expect(Buffer.compare(res.body, SOURCE_BYTES.subarray(950))).toBe(0)
    })

    it('clamps a range that runs past the end of the file', async () => {
      const res = await stream(flacTrackId, '', 'bytes=990-5000').expect(206)

      expect(res.headers['content-range']).toBe(`bytes 990-999/${SOURCE_BYTES.length}`)
      expect(res.body.length).toBe(10)
    })

    it('refuses a range that starts past the end of the file', async () => {
      const res = await stream(flacTrackId, '', 'bytes=1000-').expect(416)

      expect(res.headers['content-range']).toBe(`bytes */${SOURCE_BYTES.length}`)
    })

    it.each(['bytes0-5', 'items=0-5', 'bytes=0-5,10-20'])('sends the whole file for the unservable range %p', async (range) => {
      const res = await stream(flacTrackId, '', range).expect(200)

      expect(res.headers['content-range']).toBeUndefined()
      expect(Buffer.compare(res.body, SOURCE_BYTES)).toBe(0)
    })

    it('direct streams an MP3 even when transcoding is asked for', async () => {
      const res = await stream(mp3TrackId, '?transcode').expect(200)

      expect(res.headers['content-type']).toBe('audio/mpeg')
      expect(Buffer.compare(res.body, SOURCE_BYTES)).toBe(0)
      expect(transcodeSpy).not.toHaveBeenCalled()
    })
  })

  describe('transcoded stream', () => {
    it('transcodes at 320 kbps for the bare ?transcode the first-party player sends', async () => {
      const res = await stream(flacTrackId, '?transcode&bitrate=320').expect(200)

      expect(res.headers['content-type']).toBe('audio/mpeg')
      expect(res.headers['accept-ranges']).toBe('bytes')
      expect(Number(res.headers['content-length'])).toBe(TRANSCODED_TOTAL_320)
      expect(res.body.length).toBe(TRANSCODED_TOTAL_320)
      expect(transcodeSpy).toHaveBeenCalledWith(flacPath, 320, 0)
    })

    it.each(['?transcode', '?transcode=true', '?transcode=1'])('defaults the bitrate to 320 for %s', async (query) => {
      const res = await stream(flacTrackId, query).expect(200)

      expect(Number(res.headers['content-length'])).toBe(TRANSCODED_TOTAL_320)
      expect(transcodeSpy).toHaveBeenCalledWith(flacPath, 320, 0)
    })

    it('sizes the stream from the requested bitrate', async () => {
      const res = await stream(flacTrackId, '?transcode&bitrate=128').expect(200)

      expect(Number(res.headers['content-length'])).toBe(DURATION * 16000)
      expect(transcodeSpy).toHaveBeenCalledWith(flacPath, 128, 0)
    })

    it('encodes a non-standard bitrate at the nearest one LAME supports, and sizes it to match', async () => {
      const res = await stream(flacTrackId, '?transcode&bitrate=100').expect(200)

      expect(Number(res.headers['content-length'])).toBe(DURATION * 12000)
      expect(transcodeSpy).toHaveBeenCalledWith(flacPath, 96, 0)
    })

    it('seeks FFmpeg to the time an open-ended range starts at', async () => {
      const res = await stream(flacTrackId, '?transcode', `bytes=${BYTES_PER_SECOND_320 * 4}-`).expect(206)

      expect(res.headers['content-type']).toBe('audio/mpeg')
      expect(res.headers['content-range']).toBe(`bytes 160000-399999/${TRANSCODED_TOTAL_320}`)
      expect(Number(res.headers['content-length'])).toBe(240000)
      expect(res.body.length).toBe(240000)
      expect(transcodeSpy).toHaveBeenCalledWith(flacPath, 320, 4)
    })

    it('cuts a bounded range off at the length it promised', async () => {
      const res = await stream(flacTrackId, '?transcode', 'bytes=0-1').expect(206)

      expect(res.headers['content-range']).toBe(`bytes 0-1/${TRANSCODED_TOTAL_320}`)
      expect(Number(res.headers['content-length'])).toBe(2)
      expect(res.body.length).toBe(2)
    })

    it('refuses a range past the estimated end', async () => {
      const res = await stream(flacTrackId, '?transcode', `bytes=${TRANSCODED_TOTAL_320}-`).expect(416)

      expect(res.headers['content-range']).toBe(`bytes */${TRANSCODED_TOTAL_320}`)
      expect(transcodeSpy).not.toHaveBeenCalled()
    })
  })

  describe('transcoded stream through real FFmpeg', () => {
    let toneTrackId: string

    beforeAll(async () => {
      const tonePath = path.join(scratchDir, 'tone.flac')
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const ffmpeg = spawnSync(require('ffmpeg-static'), [
        '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2', '-c:a', 'flac', '-y', tonePath,
      ])
      expect(ffmpeg.status).toBe(0)

      const files: Repository<File> = testApp.moduleRef.get(getRepositoryToken(File))
      const tracks: Repository<MusicTrack> = testApp.moduleRef.get(getRepositoryToken(MusicTrack))
      const file = await files.save({
        fileId: uuid(),
        absolutePath: tonePath,
        relativePath: 'tone.flac',
        extension: 'flac',
        app: 'music',
        mediaType: 'music',
        size: fs.statSync(tonePath).size,
        lastSeen: new Date(),
      } as Partial<File>)
      const track = await tracks.save({ title: 'Tone', duration: 2, file } as Partial<MusicTrack>)
      toneTrackId = (await tracks.findOne({ where: { id: track.id } })).musicTrackId
    })

    beforeEach(() => {
      transcodeSpy.mockRestore()
    })

    it('delivers exactly the estimated length', async () => {
      const res = await stream(toneTrackId, '?transcode').expect(200)

      expect(Number(res.headers['content-length'])).toBe(2 * BYTES_PER_SECOND_320)
      expect(res.body.length).toBe(2 * BYTES_PER_SECOND_320)
    })

    it('stops at the end of a bounded range', async () => {
      const res = await stream(toneTrackId, '?transcode', 'bytes=0-1').expect(206)

      expect(res.body.length).toBe(2)
    })
  })

  describe('validation', () => {
    it.each([
      '?transcode=yes',
      '?transcode=maybe',
      '?transcode&bitrate=abc',
      '?transcode&bitrate=',
      '?transcode&bitrate=16',
      '?transcode&bitrate=321',
      '?transcode&bitrate=128.5',
    ])('rejects %s', async (query) => {
      await stream(flacTrackId, query).expect(400)
      expect(transcodeSpy).not.toHaveBeenCalled()
    })
  })
})
