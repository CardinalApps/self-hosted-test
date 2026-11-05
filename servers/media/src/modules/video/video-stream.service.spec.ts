import { describe, test, expect, beforeEach } from '@jest/globals'
import { Response } from 'express'
import * as fs from 'fs'
import * as path from 'path'

import { VideoStreamService, videoContentType } from './video-stream.service'

const fixtures = path.join(__dirname, '../../../tests/fixtures/video')
const movie = path.join(fixtures, 'itunes.mp4')
const movieSize = fs.statSync(movie).size

type FakeResponse = Response & {
  statusCode: number,
  headers: Record<string, string>,
}

// The two Response methods the service touches, recorded for assertions.
function fakeResponse(): FakeResponse {
  const response = {
    statusCode: 0,
    headers: {} as Record<string, string>,
    status(code: number) {
      this.statusCode = code
      return this
    },
    set(values: Record<string, string>) {
      Object.assign(this.headers, values)
      return this
    },
  }

  return response as unknown as FakeResponse
}

describe('videoContentType', () => {
  test('maps every phase-1 container to its real media type', () => {
    expect(videoContentType('/library/A.mp4')).toBe('video/mp4')
    expect(videoContentType('/library/A.m4v')).toBe('video/mp4')
    expect(videoContentType('/library/A.mov')).toBe('video/quicktime')
    expect(videoContentType('/library/A.webm')).toBe('video/webm')
    expect(videoContentType('/library/A.mkv')).toBe('video/x-matroska')
  })

  test('accepts a bare extension and is case insensitive', () => {
    expect(videoContentType('MKV')).toBe('video/x-matroska')
    expect(videoContentType('.MP4')).toBe('video/mp4')
  })

  test('maps the legacy containers too', () => {
    expect(videoContentType('/library/A.avi')).toBe('video/x-msvideo')
    expect(videoContentType('/library/A.wmv')).toBe('video/x-ms-wmv')
    expect(videoContentType('/library/A.ts')).toBe('video/mp2t')
    expect(videoContentType('/library/A.m2ts')).toBe('video/mp2t')
    expect(videoContentType('/library/A.flv')).toBe('video/x-flv')
    expect(videoContentType('/library/A.mpg')).toBe('video/mpeg')
    expect(videoContentType('/library/A.VOB')).toBe('video/mpeg')
  })

  test('falls back rather than guessing for an unknown container', () => {
    expect(videoContentType('/library/A.rmvb')).toBe('application/octet-stream')
  })
})

describe('VideoStreamService.stream', () => {
  let service: VideoStreamService
  let response: FakeResponse

  beforeEach(() => {
    service = new VideoStreamService()
    response = fakeResponse()
  })

  test('serves the whole file when there is no range', async () => {
    const body = await service.stream(movie, undefined, response)

    expect(response.statusCode).toBe(200)
    expect(response.headers['Content-Type']).toBe('video/mp4')
    expect(response.headers['Content-Length']).toBe(String(movieSize))
    expect(response.headers['Accept-Ranges']).toBe('bytes')
    expect(response.headers['Cache-Control']).toBe('private, no-cache')
    expect(body).not.toBeNull()
  })

  test('answers a closed range with 206 and a matching content range', async () => {
    const body = await service.stream(movie, 'bytes=0-1023', response)

    expect(response.statusCode).toBe(206)
    expect(response.headers['Content-Range']).toBe(`bytes 0-1023/${movieSize}`)
    expect(response.headers['Content-Length']).toBe('1024')
    expect(body).not.toBeNull()
  })

  test('answers the suffix range players use to find a trailing moov', async () => {
    await service.stream(movie, 'bytes=-1024', response)

    expect(response.statusCode).toBe(206)
    expect(response.headers['Content-Range']).toBe(`bytes ${movieSize - 1024}-${movieSize - 1}/${movieSize}`)
    expect(response.headers['Content-Length']).toBe('1024')
  })

  test('clamps an end past the last byte instead of failing', async () => {
    await service.stream(movie, 'bytes=0-99999999', response)

    expect(response.statusCode).toBe(206)
    expect(response.headers['Content-Range']).toBe(`bytes 0-${movieSize - 1}/${movieSize}`)
  })

  test('answers an unsatisfiable range with 416 and the real size, and no body', async () => {
    const body = await service.stream(movie, `bytes=${movieSize + 10}-`, response)

    expect(response.statusCode).toBe(416)
    expect(response.headers['Content-Range']).toBe(`bytes */${movieSize}`)
    expect(body).toBeNull()
  })

  test('uses a size the caller already has without stat-ing the file', async () => {
    await service.stream({ absolutePath: path.join(fixtures, 'tagged.mkv'), size: 2048 }, 'bytes=-512', response)

    expect(response.statusCode).toBe(206)
    expect(response.headers['Content-Type']).toBe('video/x-matroska')
    expect(response.headers['Content-Range']).toBe('bytes 1536-2047/2048')
  })

  test('reports a missing file rather than streaming nothing', async () => {
    await expect(service.stream('/library/does-not-exist.mp4', undefined, response)).rejects.toThrow()
  })
})
