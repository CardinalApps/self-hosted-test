import * as fs from 'fs'
import * as path from 'path'
import {
  BadRequestException,
  ForbiddenException,
  GatewayTimeoutException,
  HttpException,
  NotFoundException,
} from '@nestjs/common'

import { MediaDirsType, MediaType } from '../../utils/media'
import { getMediaDirs } from '../../utils/env'
import { LsEmptyNode, LsNode, MediaRoot } from './types'

// Network shares (SMB, NFS) can stall indefinitely, and a request must not hang with them
export const LS_TIMEOUT_MS = 10_000

const ROOT_ORDER: MediaType[] = [MediaType.MOVIES, MediaType.TV, MediaType.MUSIC, MediaType.PHOTOS]

type ListOptions = {
  removeFileNodes?: boolean,
  addEmptyNodes?: boolean,
  timeoutMs?: number,
}

const isWithin = (parent: string, child: string): boolean => {
  const relative = path.relative(parent, child)
  return relative === '' || (relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative))
}

const withTimeout = async <T>(work: Promise<T>, timeoutMs: number): Promise<T> => {
  let timer: NodeJS.Timeout
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new GatewayTimeoutException(
      'The folder took too long to list. The storage behind it may be slow or unreachable.',
    )), timeoutMs)
  })

  try {
    return await Promise.race([work, timeout])
  } finally {
    clearTimeout(timer)
  }
}

const toHttpError = (error: NodeJS.ErrnoException, notFound: string): Error => {
  if (error instanceof HttpException) return error
  switch (error?.code) {
    case 'ENOENT':
    case 'ENOTDIR':
      return new NotFoundException(notFound)
    case 'EACCES':
    case 'EPERM':
      return new ForbiddenException('The Media Server does not have permission to read this folder.')
    default:
      return error
  }
}

/**
 * The media roots this server ships with, in the order the UI shows them.
 */
export function getMediaRoots(dirs: MediaDirsType = getMediaDirs()): MediaRoot[] {
  return ROOT_ORDER
    .filter((rootDir) => !!dirs?.[rootDir])
    .map((rootDir) => ({ rootDir, name: rootDir, path: dirs[rootDir] }))
}

/**
 * Returns the path of a media root, or throws when it is not one this server serves.
 */
export function resolveMediaRoot(rootDir: MediaType, dirs: MediaDirsType = getMediaDirs()): string {
  if (!ROOT_ORDER.includes(rootDir)) {
    throw new BadRequestException(`rootDir must be one of: ${ROOT_ORDER.join(', ')}.`)
  }

  if (!dirs?.[rootDir]) {
    throw new NotFoundException(`The ${rootDir} folder is not mounted on this Media Server.`)
  }

  return dirs[rootDir]
}

/**
 * Resolves a requested path, relative to the root or absolute, to a directory inside the root.
 * The returned path keeps the caller's spelling, since library paths are stored as the tree shows them.
 */
export async function resolveListablePath(rootPath: string, requested = '', timeoutMs = LS_TIMEOUT_MS): Promise<string> {
  if (requested.includes('\0')) {
    throw new BadRequestException('The path is not valid.')
  }

  const root = path.resolve(rootPath)
  const target = path.resolve(root, requested)

  if (!isWithin(root, target)) {
    throw new ForbiddenException('The path is outside of the media folder.')
  }

  const check = async () => {
    const realRoot = await fs.promises.realpath(root)
      .catch((error) => { throw toHttpError(error, 'The media folder does not exist on this Media Server.') })
    const realTarget = await fs.promises.realpath(target)
      .catch((error) => { throw toHttpError(error, 'The folder does not exist.') })

    if (!isWithin(realRoot, realTarget)) {
      throw new ForbiddenException('The path is outside of the media folder.')
    }

    const stats = await fs.promises.stat(realTarget)
      .catch((error) => { throw toHttpError(error, 'The folder does not exist.') })

    if (!stats.isDirectory()) {
      throw new BadRequestException('The path is not a folder.')
    }

    return target
  }

  return withTimeout(check(), timeoutMs)
}

/**
 * Lists the immediate children of a directory with a single readdir. Children are not read into
 * and plain entries are not stat'ed, which matters on network shares. Only symlinks are resolved,
 * and those leading out of the root are left out.
 */
export async function listDirectory(rootPath: string, dir: string, {
  removeFileNodes = false,
  addEmptyNodes = true,
  timeoutMs = LS_TIMEOUT_MS,
}: ListOptions = {}): Promise<LsNode> {
  const list = async (): Promise<LsNode> => {
    const entries = await fs.promises.readdir(dir, { withFileTypes: true })
      .catch((error) => { throw toHttpError(error, 'The folder does not exist.') })
    let realRoot: string

    const nodes = await Promise.all(entries.map(async (entry): Promise<LsNode | null> => {
      const entryPath = path.join(dir, entry.name)
      let type: LsNode['type']

      if (entry.isDirectory()) {
        type = 'directory'
      } else if (entry.isFile()) {
        type = 'file'
      } else if (entry.isSymbolicLink()) {
        try {
          realRoot ??= await fs.promises.realpath(rootPath)
          const realEntry = await fs.promises.realpath(entryPath)
          if (!isWithin(realRoot, realEntry)) return null
          const stats = await fs.promises.stat(realEntry)
          type = stats.isDirectory() ? 'directory' : stats.isFile() ? 'file' : undefined
        } catch {
          return null
        }
      }

      if (!type || (removeFileNodes && type === 'file')) return null
      return { name: entry.name, path: entryPath, type }
    }))

    const children: Array<LsNode | LsEmptyNode> = nodes
      .filter((node) => !!node)
      .sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name) : a.type === 'directory' ? -1 : 1))

    if (!children.length && addEmptyNodes) {
      children.push({ type: 'emptyNode' })
    }

    return { name: path.basename(dir), path: dir, type: 'directory', children }
  }

  return withTimeout(list(), timeoutMs)
}
