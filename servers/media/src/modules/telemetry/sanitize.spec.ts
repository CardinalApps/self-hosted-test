import { sanitizeEvents } from './sanitize'
import { MAX_EVENTS_PER_REQUEST } from './types'

describe('sanitizeEvents', () => {
  it('keeps well shaped events', () => {
    expect(sanitizeEvents([
      { type: 'page_view', props: { route: '/album/:id' } },
      { type: 'session.ended', props: { duration: '5-15m' } },
    ])).toEqual([
      { type: 'page_view', props: { route: '/album/:id' } },
      { type: 'session.ended', props: { duration: '5-15m' } },
    ])
  })

  it('drops events whose type is not a dot namespaced identifier', () => {
    expect(sanitizeEvents([
      { type: 'Played /home/brian/Music/secret.mp3' },
      { type: '' },
      { type: 'a'.repeat(200) },
    ])).toEqual([])
  })

  it('drops prop values that are free form enough to carry user content', () => {
    const [event] = sanitizeEvents([{
      type: 'page_view',
      props: {
        route: '/album/:id',
        title: 'My Private Album Name',
        'Bad Key': 'ok',
        nested: { a: 1 },
        list: [1, 2],
        empty: null,
        long: 'x'.repeat(200),
      },
    }])

    expect(event.props).toEqual({ route: '/album/:id' })
  })

  it('keeps booleans and rounds numbers', () => {
    const [event] = sanitizeEvents([{ type: 'feature_used', props: { on: true, count: 3.7 } }])
    expect(event.props).toEqual({ on: true, count: 4 })
  })

  it('caps the number of events it will accept', () => {
    const events = Array.from({ length: MAX_EVENTS_PER_REQUEST + 10 }, () => ({ type: 'page_view' }))
    expect(sanitizeEvents(events)).toHaveLength(MAX_EVENTS_PER_REQUEST)
  })

  it('tolerates junk in place of an event list', () => {
    expect(sanitizeEvents(undefined as never)).toEqual([])
    expect(sanitizeEvents(['nope'] as never)).toEqual([])
  })
})
