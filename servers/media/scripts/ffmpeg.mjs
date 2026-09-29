#!/usr/bin/env node
/*
  Fetches, verifies and installs the FFmpeg build that ships with the Media Server: BtbN's
  static GPL build, pinned in ffmpeg-build.json with a SHA-256 per architecture.

    node scripts/ffmpeg.mjs fetch [--arch x64|arm64] [--optional]
    node scripts/ffmpeg.mjs install <dir> [--arch x64|arm64]
    node scripts/ffmpeg.mjs check <path to ffmpeg>

  fetch     puts ffmpeg, ffprobe and the license into bin/ffmpeg/linux-<arch>/, where the server
            finds them in development. --optional turns a failure into a warning, so a dev server
            still starts offline or on macOS (it then falls back to an ffmpeg on the PATH).
  install   fetch, then copy both binaries next to the packaged server in <dir> along with the
            license text and a pointer to the build's source.
  check     the license guard: fails when the build enables FDK-AAC or any other nonfree part.

  Tarballs are cached in $FFMPEG_DOWNLOAD_CACHE (default ~/.cache/cardinal-media-server/ffmpeg)
  and re-verified against the checksum every time they are used.
*/

import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const PACKAGE_ROOT = path.resolve(HERE, '..')
const BUILD = JSON.parse(fs.readFileSync(path.join(HERE, 'ffmpeg-build.json'), 'utf8'))

const BINARIES = ['ffmpeg', 'ffprobe']
const FORBIDDEN_FLAGS = ['--enable-libfdk-aac', '--enable-nonfree']
const REQUIRED_FLAGS = ['--enable-gpl']

const args = process.argv.slice(2)
const command = args[0]
const optional = args.includes('--optional')
const arch = option('--arch') ?? process.arch

// Reads the value that follows a flag.
function option(flag) {
  const index = args.indexOf(flag)
  return index === -1 ? undefined : args[index + 1]
}

function fail(message) {
  if (optional) {
    console.warn(`[ffmpeg] ${message}`)
    console.warn('[ffmpeg] Continuing without the bundled build; FFMPEG_PATH, FFPROBE_PATH or the PATH will be used.')
    process.exit(0)
  }

  console.error(`[ffmpeg] ${message}`)
  process.exit(1)
}

function devDir(targetArch) {
  return path.join(PACKAGE_ROOT, 'bin', 'ffmpeg', `linux-${targetArch}`)
}

function cacheDir() {
  const base = process.env.FFMPEG_DOWNLOAD_CACHE
    || path.join(process.env.XDG_CACHE_HOME || path.join(os.homedir(), '.cache'), 'cardinal-media-server', 'ffmpeg')

  fs.mkdirSync(base, { recursive: true })

  return base
}

async function sha256(file) {
  const hash = createHash('sha256')
  await pipeline(fs.createReadStream(file), hash)
  return hash.digest('hex')
}

// Downloads the pinned tarball into the cache unless a copy with the right checksum is there.
async function download(asset) {
  const target = path.join(cacheDir(), asset.name)

  if (fs.existsSync(target) && await sha256(target) === asset.sha256) {
    return target
  }

  const url = `${BUILD.source}/releases/download/${BUILD.release}/${asset.name}`
  const partial = `${target}.${process.pid}.partial`

  console.log(`[ffmpeg] Downloading ${url}`)

  const response = await fetch(url)

  if (!response.ok || !response.body) {
    throw new Error(`Download failed with HTTP ${response.status}: ${url}`)
  }

  await pipeline(Readable.fromWeb(response.body), fs.createWriteStream(partial))

  const actual = await sha256(partial)

  if (actual !== asset.sha256) {
    fs.rmSync(partial, { force: true })
    throw new Error(`Checksum mismatch for ${asset.name}: expected ${asset.sha256}, got ${actual}`)
  }

  fs.renameSync(partial, target)

  return target
}

function isInstalled(dir) {
  try {
    const stamp = JSON.parse(fs.readFileSync(path.join(dir, 'BUILD.json'), 'utf8'))
    return stamp.release === BUILD.release && BINARIES.every((name) => fs.existsSync(path.join(dir, name)))
  } catch {
    return false
  }
}

// Extracts both binaries and the license out of the tarball into the dev directory.
async function fetchBuild(targetArch) {
  if (os.platform() !== 'linux') {
    fail(`BtbN publishes no ${os.platform()} build. Install ffmpeg yourself or set FFMPEG_PATH and FFPROBE_PATH.`)
  }

  const asset = BUILD.assets[targetArch]

  if (!asset) {
    fail(`No FFmpeg build is pinned for ${targetArch}. Pinned: ${Object.keys(BUILD.assets).join(', ')}`)
  }

  const dir = devDir(targetArch)

  if (isInstalled(dir)) {
    return dir
  }

  let tarball

  try {
    tarball = await download(asset)
  } catch (error) {
    fail(error.message)
  }

  const staging = `${dir}.${process.pid}.staging`
  const root = asset.name.replace(/\.tar\.xz$/, '')

  fs.rmSync(staging, { recursive: true, force: true })
  fs.mkdirSync(staging, { recursive: true })

  execFileSync('tar', [
    '-xJf', tarball,
    '-C', staging,
    '--strip-components', '1',
    `${root}/bin/ffmpeg`,
    `${root}/bin/ffprobe`,
    `${root}/LICENSE.txt`,
  ])

  for (const name of BINARIES) {
    fs.renameSync(path.join(staging, 'bin', name), path.join(staging, name))
  }

  fs.rmdirSync(path.join(staging, 'bin'))
  fs.writeFileSync(path.join(staging, 'BUILD.json'), `${JSON.stringify({ ...BUILD, asset }, null, 2)}\n`)

  if (targetArch === process.arch) {
    checkLicense(path.join(staging, 'ffmpeg'))
  }

  fs.rmSync(dir, { recursive: true, force: true })
  fs.mkdirSync(path.dirname(dir), { recursive: true })
  fs.renameSync(staging, dir)

  console.log(`[ffmpeg] ${BUILD.version} (${BUILD.release}) ready in ${path.relative(process.cwd(), dir) || dir}`)

  return dir
}

// The license guard. Anything nonfree would make the bundle unredistributable.
function checkLicense(ffmpeg) {
  let buildconf

  try {
    buildconf = execFileSync(ffmpeg, ['-hide_banner', '-buildconf'], { encoding: 'utf8' })
  } catch (error) {
    fail(`Could not run ${ffmpeg} -buildconf: ${error.message}`)
  }

  const flags = buildconf.split(/\s+/)
  const forbidden = FORBIDDEN_FLAGS.filter((flag) => flags.includes(flag))
  const missing = REQUIRED_FLAGS.filter((flag) => !flags.includes(flag))

  if (forbidden.length || missing.length) {
    // Never soft: a build that fails the guard must not ship, even from a dev fetch
    console.error(`[ffmpeg] ${ffmpeg} fails the license guard.`)
    forbidden.forEach((flag) => console.error(`[ffmpeg]   forbidden: ${flag}`))
    missing.forEach((flag) => console.error(`[ffmpeg]   missing: ${flag}`))
    process.exit(1)
  }

  console.log(`[ffmpeg] License guard passed for ${ffmpeg}`)
}

// Copies the binaries, the license and the source pointer next to the packaged server.
async function install(target, targetArch) {
  const dir = await fetchBuild(targetArch)
  const licenses = path.join(target, 'licenses', 'ffmpeg')

  fs.mkdirSync(licenses, { recursive: true })

  for (const name of BINARIES) {
    fs.copyFileSync(path.join(dir, name), path.join(target, name))
    fs.chmodSync(path.join(target, name), 0o755)
  }

  fs.copyFileSync(path.join(dir, 'LICENSE.txt'), path.join(licenses, 'LICENSE.txt'))
  fs.writeFileSync(path.join(licenses, 'SOURCE.txt'), [
    'The ffmpeg and ffprobe programs next to the Media Server are FFmpeg, built by BtbN/FFmpeg-Builds.',
    'They are separate programs, licensed under the GNU GPL version 3 (LICENSE.txt), and are not',
    'part of Cardinal Media Server.',
    '',
    `FFmpeg version: ${BUILD.version}`,
    `FFmpeg source:  ${BUILD.ffmpegSource}`,
    `Build:          ${BUILD.source}/releases/tag/${BUILD.release} (${BUILD.assets[targetArch].name})`,
    `Build scripts:  ${BUILD.source} (every library the build links, with its version and source)`,
    '',
  ].join('\n'))

  console.log(`[ffmpeg] Installed ffmpeg and ffprobe into ${target}`)
}

switch (command) {
  case 'fetch':
    await fetchBuild(arch)
    break

  case 'install': {
    const target = args[1]

    if (!target || target.startsWith('--')) {
      fail('Usage: ffmpeg.mjs install <dir> [--arch x64|arm64]')
    }

    await install(path.resolve(target), arch)
    break
  }

  case 'check': {
    const ffmpeg = args[1]

    if (!ffmpeg || !fs.existsSync(ffmpeg)) {
      fail(`Usage: ffmpeg.mjs check <path to ffmpeg> (got ${ffmpeg ?? 'nothing'})`)
    }

    checkLicense(ffmpeg)
    break
  }

  default:
    fail('Usage: ffmpeg.mjs fetch|install|check (see the header of scripts/ffmpeg.mjs)')
}
