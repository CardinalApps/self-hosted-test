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
})
