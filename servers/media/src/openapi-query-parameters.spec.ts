import * as fs from 'fs'
import * as path from 'path'

/*
  A query DTO property the @nestjs/swagger plugin cannot type (an inline string-literal union, or a
  `string | number`) does not just degrade: it can drop every parameter the endpoint has. These run
  against the committed openapi.json, like openapi-enum-fidelity.spec.ts.
*/

const spec = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'openapi.json'), 'utf8'))

const parameter = (route: string, name: string) => spec.paths[route].get.parameters
  .find((param) => param.name === name)

describe('openapi.json query parameters', () => {
  describe('GET /api/v1/music/releases/{id}/cover', () => {
    const route = '/api/v1/music/releases/{id}/cover'

    it('documents the id path parameter', () => {
      expect(parameter(route, 'id')).toMatchObject({ in: 'path', required: true, schema: { type: 'string' } })
    })

    it('documents size as a string enum', () => {
      expect(parameter(route, 'size')).toMatchObject({
        in: 'query',
        required: false,
        schema: { type: 'string', enum: ['small_nocrop', 'medium_nocrop'], default: 'small_nocrop' },
      })
    })
  })

  describe('GET /api/v1/photo/{id}/thumbnail', () => {
    const route = '/api/v1/photo/{id}/thumbnail'

    it('documents size as a string enum', () => {
      expect(parameter(route, 'size')).toMatchObject({
        in: 'query',
        required: false,
        schema: { type: 'string', enum: ['small_nocrop', 'medium_nocrop'], default: 'small_nocrop' },
      })
    })
  })

  describe('GET /api/v1/music/stream/{id}', () => {
    const route = '/api/v1/music/stream/{id}'

    it('documents transcode as a boolean that defaults to off', () => {
      expect(parameter(route, 'transcode')).toMatchObject({
        in: 'query',
        required: false,
        schema: { type: 'boolean', default: false },
      })
    })

    it('documents the bitrate bounds and default', () => {
      expect(parameter(route, 'bitrate')).toMatchObject({
        in: 'query',
        required: false,
        schema: { type: 'integer', minimum: 32, maximum: 320, default: 320 },
      })
    })
  })

  describe.each([
    '/api/v1/music/tracks',
    '/api/v1/music/releases',
    '/api/v1/music/artists',
  ])('GET %s', (route) => {
    it('documents search', () => {
      expect(parameter(route, 'search')).toMatchObject({
        in: 'query',
        required: false,
        schema: { type: 'string', maxLength: 200 },
      })
      expect(parameter(route, 'search').description).toEqual(expect.any(String))
    })
  })
})
