import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import * as request from 'supertest'

import { createTestApp, destroyTestApp, TestApp } from '../../helpers/create-app'
import { loginAsGuest } from '../../helpers/guest'
import { UserService } from '../../../src/modules/user/user.service'

/* eslint-disable turbo/no-undeclared-env-vars */
const ROOT_ENV_VARS = ['MUSIC_DIR', 'PHOTOS_DIR', 'MOVIES_DIR', 'TV_DIR']

let testApp: TestApp
let adminToken: string
let newcomerToken: string
let sandbox: string
let movies: string
let tv: string
const originalEnv: Record<string, string | undefined> = {}

const get = (url: string, token: string = adminToken) => request(testApp.app.getHttpServer())
  .get(url)
  .set('Authorization', `Bearer ${token}`)

beforeAll(async () => {
  testApp = await createTestApp()
  adminToken = await loginAsGuest(testApp)

  await testApp.moduleRef.get(UserService).createUser({
    dto: { username: 'ls-newcomer', password: 'somepassword', role: 'newcomer' },
  })
  const loginRes = await request(testApp.app.getHttpServer())
    .post('/api/v1/auth/login')
    .set('cardinal-app', 'music')
    .send({ username: 'ls-newcomer', password: 'somepassword' })
    .expect(201)
  newcomerToken = loginRes.body.JWT

  // Set after boot, so nothing at startup indexes or watches the sandbox
  sandbox = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'cardinal-ls-it-')))
  movies = path.join(sandbox, 'movies')
  tv = path.join(sandbox, 'tv')
  fs.mkdirSync(path.join(movies, 'open'), { recursive: true })
  fs.mkdirSync(path.join(movies, 'dcu'))
  fs.mkdirSync(path.join(tv, 'open'), { recursive: true })
  fs.mkdirSync(path.join(sandbox, 'secrets'))

  for (const name of ROOT_ENV_VARS) {
    originalEnv[name] = process.env[name]
    delete process.env[name]
  }
  process.env.MOVIES_DIR = movies
  process.env.TV_DIR = tv
}, 90000)

afterAll(async () => {
  for (const name of ROOT_ENV_VARS) {
    if (originalEnv[name] === undefined) delete process.env[name]
    else process.env[name] = originalEnv[name]
  }
  fs.rmSync(sandbox, { recursive: true, force: true })
  await destroyTestApp(testApp)
})

describe('GET /api/v1/ls/roots', () => {
  it('lists only the configured media roots', async () => {
    const res = await get('/api/v1/ls/roots').expect(200)

    expect(res.body).toEqual([
      { rootDir: 'movies', name: 'movies', path: movies },
      { rootDir: 'tv', name: 'tv', path: tv },
    ])
  })

  it('returns 403 without Files.List', () => {
    return get('/api/v1/ls/roots', newcomerToken).expect(403)
  })
})

describe('GET /api/v1/ls', () => {
  it('lists the top level of a root', async () => {
    const res = await get('/api/v1/ls?rootDir=movies').expect(200)

    expect(res.body).toEqual({
      name: 'movies',
      path: movies,
      type: 'directory',
      children: [
        { name: 'dcu', path: path.join(movies, 'dcu'), type: 'directory' },
        { name: 'open', path: path.join(movies, 'open'), type: 'directory' },
      ],
    })
  })

  it('lists a folder by the absolute path a previous listing returned', async () => {
    const res = await get(`/api/v1/ls?rootDir=movies&path=${encodeURIComponent(path.join(movies, 'open'))}`).expect(200)

    expect(res.body.children).toEqual([{ type: 'emptyNode' }])
  })

  it('returns 404 for a root this server has not mounted', () => {
    return get('/api/v1/ls?rootDir=music').expect(404)
  })

  it('returns 400 for a rootDir that is not a media root', () => {
    return get('/api/v1/ls?rootDir=etc').expect(400)
  })

  it('returns 400 without a rootDir', () => {
    return get('/api/v1/ls').expect(400)
  })

  it.each([
    ['..'],
    ['../secrets'],
    ['open/../../secrets'],
  ])('returns 403 for the traversal %s', (traversal) => {
    return get(`/api/v1/ls?rootDir=movies&path=${encodeURIComponent(traversal)}`).expect(403)
  })

  it('returns 403 for an absolute path outside the root', () => {
    return get(`/api/v1/ls?rootDir=movies&path=${encodeURIComponent('/etc')}`).expect(403)
  })

  it('returns 403 for a path in another root', () => {
    return get(`/api/v1/ls?rootDir=movies&path=${encodeURIComponent(path.join(tv, 'open'))}`).expect(403)
  })

  it('returns 403 without Files.List', () => {
    return get('/api/v1/ls?rootDir=movies', newcomerToken).expect(403)
  })
})
