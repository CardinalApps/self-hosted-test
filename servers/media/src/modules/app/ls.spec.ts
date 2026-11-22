import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import { BadRequestException, ForbiddenException, GatewayTimeoutException, NotFoundException } from '@nestjs/common'

import { getMediaRoots, listDirectory, resolveListablePath, resolveMediaRoot } from './ls'
import { MediaType } from '../../utils/media'

let sandbox: string
let root: string
let outside: string

beforeEach(() => {
  sandbox = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'cardinal-ls-')))
  root = path.join(sandbox, 'movies')
  outside = path.join(sandbox, 'secrets')
  fs.mkdirSync(path.join(root, 'open', 'Big Buck Bunny (2008)'), { recursive: true })
  fs.mkdirSync(path.join(root, 'dcu'))
  fs.mkdirSync(path.join(root, 'empty'))
  fs.writeFileSync(path.join(root, 'open', 'poster.jpg'), '')
  fs.mkdirSync(outside)
  fs.writeFileSync(path.join(outside, 'passwd'), '')
})

afterEach(() => {
  jest.restoreAllMocks()
  fs.rmSync(sandbox, { recursive: true, force: true })
})

describe('getMediaRoots', () => {
  it('lists only the configured roots, in movies, tv, music, photos order', () => {
    expect(getMediaRoots({ photos: '/photos', movies: '/movies', music: undefined, tv: '/tv' })).toEqual([
      { rootDir: MediaType.MOVIES, name: 'movies', path: '/movies' },
      { rootDir: MediaType.TV, name: 'tv', path: '/tv' },
      { rootDir: MediaType.PHOTOS, name: 'photos', path: '/photos' },
    ])
  })
})

describe('resolveMediaRoot', () => {
  it('returns the path of a configured root', () => {
    expect(resolveMediaRoot(MediaType.MOVIES, { movies: root })).toBe(root)
  })

  it('throws 404 for a root this server has not mounted', () => {
    expect(() => resolveMediaRoot(MediaType.MUSIC, { movies: root })).toThrow(NotFoundException)
  })

  it('throws 400 for anything that is not a media root', () => {
    expect(() => resolveMediaRoot('etc' as MediaType, { movies: root })).toThrow(BadRequestException)
  })
})

describe('resolveListablePath', () => {
  it('resolves the root itself when no path is given', async () => {
    await expect(resolveListablePath(root)).resolves.toBe(root)
    await expect(resolveListablePath(root, '')).resolves.toBe(root)
  })

  it('accepts a path relative to the root', async () => {
    await expect(resolveListablePath(root, 'open')).resolves.toBe(path.join(root, 'open'))
  })

  it('accepts an absolute path inside the root, as the tree sends back', async () => {
    await expect(resolveListablePath(root, path.join(root, 'open'))).resolves.toBe(path.join(root, 'open'))
  })

  it.each([
    ['..'],
    ['../secrets'],
    ['open/../../secrets'],
  ])('rejects the traversal %s with 403', async (requested) => {
    await expect(resolveListablePath(root, requested)).rejects.toThrow(ForbiddenException)
  })

  it('rejects an absolute path outside the root with 403', async () => {
    await expect(resolveListablePath(root, outside)).rejects.toThrow(ForbiddenException)
    await expect(resolveListablePath(root, '/etc')).rejects.toThrow(ForbiddenException)
  })

  it('rejects a sibling that only shares the root as a prefix', async () => {
    fs.mkdirSync(`${root}-private`)
    await expect(resolveListablePath(root, `${root}-private`)).rejects.toThrow(ForbiddenException)
  })

  it('rejects a symlink that escapes the root with 403', async () => {
    fs.symlinkSync(outside, path.join(root, 'escape'))
    await expect(resolveListablePath(root, 'escape')).rejects.toThrow(ForbiddenException)
  })

  it('follows a symlink that stays inside the root', async () => {
    fs.symlinkSync(path.join(root, 'dcu'), path.join(root, 'alias'))
    await expect(resolveListablePath(root, 'alias')).resolves.toBe(path.join(root, 'alias'))
  })

  it('allows a root that is itself a symlink', async () => {
    const linkedRoot = path.join(sandbox, 'linked-movies')
    fs.symlinkSync(root, linkedRoot)
    await expect(resolveListablePath(linkedRoot, 'open')).resolves.toBe(path.join(linkedRoot, 'open'))
  })

  it('throws 404 for a path that does not exist', async () => {
    await expect(resolveListablePath(root, 'nope')).rejects.toThrow(NotFoundException)
  })

  it('throws 404 when the root itself is missing', async () => {
    await expect(resolveListablePath(path.join(sandbox, 'tv'))).rejects.toThrow(NotFoundException)
  })

  it('throws 400 for a file', async () => {
    await expect(resolveListablePath(root, 'open/poster.jpg')).rejects.toThrow(BadRequestException)
  })

  it('throws 400 for a path with a null byte', async () => {
    await expect(resolveListablePath(root, 'open\0')).rejects.toThrow(BadRequestException)
  })
})

describe('listDirectory', () => {
  it('lists the immediate children, directories first, without reading into them', async () => {
    const readdir = jest.spyOn(fs.promises, 'readdir')

    const listed = await listDirectory(root, path.join(root, 'open'))

    expect(listed).toEqual({
      name: 'open',
      path: path.join(root, 'open'),
      type: 'directory',
      children: [
        { name: 'Big Buck Bunny (2008)', path: path.join(root, 'open', 'Big Buck Bunny (2008)'), type: 'directory' },
        { name: 'poster.jpg', path: path.join(root, 'open', 'poster.jpg'), type: 'file' },
      ],
    })
    expect(readdir).toHaveBeenCalledTimes(1)
  })

  it('drops files when asked to', async () => {
    const listed = await listDirectory(root, path.join(root, 'open'), { removeFileNodes: true })

    expect(listed.children).toEqual([
      { name: 'Big Buck Bunny (2008)', path: path.join(root, 'open', 'Big Buck Bunny (2008)'), type: 'directory' },
    ])
  })

  it('marks an empty directory with an empty node', async () => {
    const listed = await listDirectory(root, path.join(root, 'empty'))
    expect(listed.children).toEqual([{ type: 'emptyNode' }])
  })

  it('leaves an empty directory empty when empty nodes are off', async () => {
    const listed = await listDirectory(root, path.join(root, 'empty'), { addEmptyNodes: false })
    expect(listed.children).toEqual([])
  })

  it('hides symlinks that point outside the root', async () => {
    fs.symlinkSync(outside, path.join(root, 'dcu', 'escape'))
    fs.symlinkSync(path.join(root, 'open'), path.join(root, 'dcu', 'inside'))

    const listed = await listDirectory(root, path.join(root, 'dcu'))

    expect(listed.children).toEqual([
      { name: 'inside', path: path.join(root, 'dcu', 'inside'), type: 'directory' },
    ])
  })

  it('throws 504 when the filesystem does not answer in time', async () => {
    jest.spyOn(fs.promises, 'readdir').mockImplementation(() => new Promise(() => {}))

    await expect(listDirectory(root, root, { timeoutMs: 20 })).rejects.toThrow(GatewayTimeoutException)
  })
})
