import * as fs from 'fs'
import * as path from 'path'

import { DynamicQueueType, QueueSeedMediaType, QueueType } from './modules/playback-queue/dtos/CreatePlaybackQueue.dto'
import { StateChangeAction } from './modules/indexing/enums'
import { InvitationType } from './modules/invitation/invitation.entity'
import { RatingMediaType } from './modules/rating/rating.entity'
import { PlaybackQueueItemMediaType } from './modules/playback-queue/playback-queue-item.entity'

/*
  The @nestjs/swagger CLI plugin only reads files matching its DTO filename suffix, and it
  degrades inline string-literal unions to `type: object` rather than an enum. Both failures
  are silent: the server boots, the spec is written, and only the generated document is wrong.
  These assertions run against the committed openapi.json, so a regression shows up as a
  failing test rather than as a client that cannot see the values it is allowed to send.
*/

const spec = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'openapi.json'), 'utf8'))
const schemas = spec.components.schemas

describe('openapi.json enum fidelity', () => {
  describe('CreatePlaybackQueueDto', () => {
    const schema = schemas.CreatePlaybackQueueDto

    it('is not an empty object, which is what a mis-named DTO file produces', () => {
      expect(Object.keys(schema.properties)).toEqual(
        expect.arrayContaining(['type', 'dynamicType', 'seedMediaType', 'seedMediaId', 'libraries', 'staticItems']),
      )
    })

    it('emits type as a string enum', () => {
      expect(schema.properties.type).toMatchObject({ type: 'string', enum: ['static', 'dynamic'] })
    })

    it('emits dynamicType as a string enum', () => {
      expect(schema.properties.dynamicType).toMatchObject({
        type: 'string',
        enum: ['true_shuffle', 'house_mix', 'encore', 'undertow', 'fresh_music', 'fresh_release'],
      })
    })

    it('emits seedMediaType as a string enum', () => {
      expect(schema.properties.seedMediaType).toMatchObject({
        type: 'string',
        enum: ['music_release', 'music_artist'],
      })
    })
  })

  describe('PlaybackQueue', () => {
    const schema = schemas.PlaybackQueue

    it.each([
      ['type', ['static', 'dynamic']],
      ['dynamicType', ['true_shuffle', 'house_mix', 'encore', 'undertow', 'fresh_music', 'fresh_release']],
      ['seedMediaType', ['music_release', 'music_artist']],
    ])('emits %s as a string enum', (property: string, values: string[]) => {
      expect(schema.properties[property]).toMatchObject({ type: 'string', enum: values })
    })
  })

  describe('PlaybackQueueItem', () => {
    it('emits mediaType as a string enum rather than the object a string union degrades to', () => {
      expect(schemas.PlaybackQueueItem.properties.mediaType).toMatchObject({
        type: 'string',
        enum: ['music_track', 'video'],
      })
    })
  })

  describe('Rating', () => {
    it('emits mediaType as a string enum rather than the object a string union degrades to', () => {
      expect(schemas.Rating.properties.mediaType).toMatchObject({
        type: 'string',
        enum: ['music_track', 'movie', 'tv_show', 'tv_episode'],
      })
    })
  })

  describe('SetRatingDto', () => {
    it('emits mediaType as a string enum carrying every media type ratings cover', () => {
      expect(schemas.SetRatingDto.properties.mediaType).toMatchObject({
        type: 'string',
        enum: ['music_track', 'movie', 'tv_show', 'tv_episode'],
      })
    })
  })

  describe('StateChangeActionDto', () => {
    it('emits action as a string enum', () => {
      expect(schemas.StateChangeActionDto.properties.action).toMatchObject({
        type: 'string',
        enum: ['pause', 'resume', 'stop'],
      })
    })
  })

  /*
    The spec is generated from these enums, so a value renamed in TypeScript would rewrite the
    spec and both sides would agree while every stored row and existing client broke. Pinning
    the wire strings here is what makes the assertions above meaningful.
  */
  describe('enum values are the wire format', () => {
    it('pins the playback queue values', () => {
      expect(Object.values(QueueType)).toEqual(['static', 'dynamic'])
      expect(Object.values(DynamicQueueType)).toEqual([
        'true_shuffle',
        'house_mix',
        'encore',
        'undertow',
        'fresh_music',
        'fresh_release',
      ])
      expect(Object.values(QueueSeedMediaType)).toEqual(['music_release', 'music_artist'])
    })

    it('pins the rating media types', () => {
      expect(Object.values(RatingMediaType)).toEqual(['music_track', 'movie', 'tv_show', 'tv_episode'])
    })

    it('pins the queue item media types', () => {
      expect(Object.values(PlaybackQueueItemMediaType)).toEqual(['music_track', 'video'])
    })

    it('pins the indexing and invitation values', () => {
      expect(Object.values(StateChangeAction)).toEqual(['pause', 'resume', 'stop'])
      expect(Object.values(InvitationType)).toEqual(['link', 'user'])
    })
  })
})
