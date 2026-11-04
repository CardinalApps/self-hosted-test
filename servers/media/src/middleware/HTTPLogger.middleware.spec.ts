import { loggableUrl } from './HTTPLogger.middleware'

describe('loggableUrl', () => {
  it('keeps a plain path as it is', () => {
    expect(loggableUrl('/api/v1/music/artists')).toBe('/api/v1/music/artists')
  })

  /* The query string is the whole point of logging the URL: it is what
     separates a cheap request from the one that pulled a whole discography. */
  it('keeps the query string', () => {
    expect(loggableUrl('/api/v1/music/artist/abc?summary=true'))
      .toBe('/api/v1/music/artist/abc?summary=true')
  })

  it('redacts a token travelling in the query string', () => {
    const logged = loggableUrl('/api/v1/music/stream/abc?token=header.payload.signature&transcode=true')

    expect(logged).not.toContain('header.payload.signature')
    expect(logged).toContain('token=REDACTED')
    expect(logged).toContain('transcode=true')
  })

  it('redacts the deprecated authorization alias too', () => {
    expect(loggableUrl('/api/v1/events?authorization=header.payload.signature'))
      .toBe('/api/v1/events?authorization=REDACTED')
  })

  /* A transcode session's id is the credential for its playlists and segments, for hours on a
     LAN, so it never reaches a log file; a tag still tells one session's requests from another's. */
  it('replaces a transcode session id in the path with a tag', () => {
    const id = 'XimkQrKWQZXnoqLoak2MuP1eKo_6Fbc2'
    const segment = loggableUrl(`/api/v1/transcode/sessions/${id}/audio-1/12.m4s`)
    const master = loggableUrl(`/api/v1/transcode/sessions/${id}/master.m3u8`)

    expect(segment).not.toContain(id)
    expect(segment).toMatch(/^\/api\/v1\/transcode\/sessions\/~[\w-]{8}\/audio-1\/12\.m4s$/)
    expect(master.split('/')[5]).toBe(segment.split('/')[5])
    expect(loggableUrl(`/api/v1/transcode/sessions/${id}`)).not.toContain(id)
    expect(loggableUrl(`/api/v1/transcode/bench/sessions/${id}`)).not.toContain(id)
  })

  it('leaves the bench page and other transcode routes as they are', () => {
    expect(loggableUrl('/api/v1/transcode/bench')).toBe('/api/v1/transcode/bench')
    expect(loggableUrl('/api/v1/cinema/videos/abc/playback')).toBe('/api/v1/cinema/videos/abc/playback')
  })
})
