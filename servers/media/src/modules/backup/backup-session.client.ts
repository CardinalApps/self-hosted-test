import { Injectable, Logger, Scope } from '@nestjs/common'
import { Endpoint } from '@cardinalapps/topology/dist/cjs'

import { OutboundRequestError, failureReason, requestTarget } from '../../utils/outbound'

import { BackupsCloudService } from './backups-cloud.service'
import { BackupsProxyResponse } from './types'

// The gateway refuses a part above this, and R2 refuses every part but the last below the floor, so
// a run's part size has to sit between them and stay the same for the whole blob.
export const MAX_PART_BYTES = 94_371_840
export const MIN_PART_BYTES = 5 * 1024 * 1024

/*
 * Knob. Each part is held in memory while it uploads, and several tasks upload at once, so this
 * trades request count against peak footprint on hardware that may be a single-board computer.
 */
export const UPLOAD_PART_BYTES = 16 * 1024 * 1024

// Knob. Renewing this far ahead leaves room for a long part to finish on the token it started with.
export const SESSION_RENEW_LEAD_MS = 5 * 60 * 1000

export function shouldRenewSession(expiresAt: Date, now: Date = new Date()): boolean {
  const expiry = expiresAt?.getTime?.()

  if (typeof expiry !== 'number' || Number.isNaN(expiry)) {
    return true
  }

  return expiry - now.getTime() < SESSION_RENEW_LEAD_MS
}

/**
 * The byte ranges one blob is uploaded in. A zero-length file still has one part, because the
 * gateway stores what it is given rather than inferring an empty blob from no request at all.
 */
export function partSizes(totalBytes: number, partBytes: number = UPLOAD_PART_BYTES): number[] {
  if (totalBytes <= partBytes) {
    return [totalBytes]
  }

  const sizes: number[] = []
  let remaining = totalBytes

  while (remaining > 0) {
    const take = Math.min(partBytes, remaining)
    sizes.push(take)
    remaining -= take
  }

  return sizes
}

/**
 * A response body as pieces, whichever way the runtime hands one over.
 */
export async function *readBody(response: Response): AsyncGenerator<Uint8Array> {
  const body = response.body as unknown

  if (body && typeof (body as AsyncIterable<Uint8Array>)[Symbol.asyncIterator] === 'function') {
    for await (const chunk of body as AsyncIterable<Uint8Array>) {
      yield chunk instanceof Uint8Array ? chunk : new Uint8Array(chunk)
    }
    return
  }

  if (body && typeof (body as ReadableStream<Uint8Array>).getReader === 'function') {
    const reader = (body as ReadableStream<Uint8Array>).getReader()

    for (;;) {
      const { done, value } = await reader.read()
      if (done) return
      if (value) yield value
    }
  }

  yield new Uint8Array(await response.arrayBuffer())
}

export function refusalMessageKey(reason?: string): string {
  return `backups.refused.${reason ?? 'unknown'}`
}

/**
 * The cloud declined to open or renew a session. `reason` is the service's own stable code, carried
 * so the surfaces above can tell an account that is out of room from one that never had access.
 */
export class BackupSessionRefusedError extends Error {
  constructor(readonly reason: string | undefined, readonly status: number) {
    super(refusalMessageKey(reason))
    this.name = 'BackupSessionRefusedError'
  }
}

/**
 * The gateway stopped accepting bytes for this session — the ceiling was crossed mid-transfer, or
 * the control plane revoked it. Nothing more will be accepted, so the run drains rather than retries.
 */
export class BackupSessionStoppedError extends Error {
  constructor(readonly code: string) {
    super(`backups.session.${code}`)
    this.name = 'BackupSessionStoppedError'
  }
}

type SessionState = {
  sessionId: string,
  token: string,
  gatewayUrl: string,
  expiresAt: Date,
  maxBytes: number,
}

export type CommitInput = {
  manifestPath: string,
  manifestSha256: string,
  bytesAdded: number,
  fileCount: number,
  totalLogicalBytes: number,
}

export type PutOutcome = 'created' | 'already_exists'

/**
 * What a restore needs from the cloud before it can read anything: where the snapshot it is
 * restoring is described, and, when the backup is end to end, the wrapped key that opens it.
 *
 * The key travels with the session rather than being fetched: it is the one thing a restore needs
 * that is not content, and the passphrase that opens it never leaves this machine either way.
 */
export type RestoreSession = {
  manifestPath: string,
  // base64 of the opaque wrapped-key blob, which carries the parameters it was derived under
  wrappedKey: string | null,
}

/**
 * One upload session, from issuance to commit: the token it is addressed with, the renewals that
 * keep it alive, and every byte that goes through the gateway under it.
 *
 * Once the session is stopped — a refused renewal, or a ceiling the gateway enforced mid-write —
 * `drainReason` is set and stays set. The run reads it to stop handing out new work while the
 * transfers already in flight finish against whatever the session will still accept.
 */
@Injectable({ scope: Scope.TRANSIENT })
export class BackupSessionClient {
  constructor(private readonly backupsCloudService: BackupsCloudService) {}

  private session: SessionState | null = null
  private renewal: Promise<void> | null = null
  private stopped: BackupSessionStoppedError | BackupSessionRefusedError | null = null

  // What the gateway has counted for this session, which is what the commit declares
  private transferred = 0

  get sessionId(): string | null {
    return this.session?.sessionId ?? null
  }

  get transferredBytes(): number {
    return this.transferred
  }

  get drainReason(): string | null {
    return this.stopped?.message ?? null
  }

  async open(cloudBackupId: string, plannedBytes: number, plannedFiles: number): Promise<void> {
    const response = await this.backupsCloudService.request(
      `/backups/${cloudBackupId}/sessions` as Endpoint,
      'POST',
      { plannedBytes, plannedFiles },
    )

    this.session = this.readSession(response)
  }

  /**
   * Opens a read session over one snapshot. The cloud resolves the session's ceiling itself, and
   * resolves it again at every renewal, so nothing here has to interpret one.
   */
  async openRestore(cloudBackupId: string, snapshotId: string): Promise<RestoreSession> {
    const response = await this.backupsCloudService.request(
      `/backups/${cloudBackupId}/snapshots/${snapshotId}/restore-sessions` as Endpoint,
      'POST',
    )

    this.session = this.readSession(response)

    const body = response.body as {
      manifestPath?: string,
      wrappedKey?: string | null,
    }

    if (!body?.manifestPath) {
      throw new Error('backups.restore.no_manifest')
    }

    return {
      manifestPath: body.manifestPath,
      wrappedKey: body.wrappedKey ?? null,
    }
  }

  /**
   * Streams one stored object back. The bytes are metered as they are served, so a ceiling crossed
   * mid-download stops the session here the same way a refused upload does.
   */
  async *getObject(path: string): AsyncGenerator<Uint8Array> {
    const token = await this.currentToken()

    const response = await this.gatewayFetch('GET', `${this.session.gatewayUrl}/s/${this.session.sessionId}/${path}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/octet-stream',
      },
    })

    if (response.status === 413 || response.status === 403) {
      const body = await response.json().catch(() => null)
      this.stopped = new BackupSessionStoppedError((body as { error?: string })?.error ?? 'refused')
      throw this.stopped
    }

    if (response.status >= 400) {
      throw new Error(`The backup gateway returned ${response.status} for ${path}`)
    }

    for await (const chunk of readBody(response)) {
      this.transferred += chunk.byteLength
      yield chunk
    }
  }

  /**
   * The session token, renewed first if it is close enough to expiry that a transfer started now
   * might outlive it. Concurrent callers share one renewal rather than each asking for their own.
   */
  async currentToken(): Promise<string> {
    this.assertRunning()

    if (!shouldRenewSession(this.session.expiresAt)) {
      return this.session.token
    }

    if (!this.renewal) {
      this.renewal = this.renew().finally(() => {
        this.renewal = null
      })
    }

    await this.renewal
    this.assertRunning()

    return this.session.token
  }

  /**
   * Uploads one blob, in parts when it is bigger than a single request may carry. An already-stored
   * content id comes back as a dedupe hit rather than a failure — the bytes are there either way.
   */
  async putBlob(contentId: string, parts: AsyncIterable<Uint8Array>, totalBytes: number): Promise<PutOutcome> {
    const sizes = partSizes(totalBytes)

    if (sizes.length === 1) {
      const [body] = await this.collectParts(parts, sizes)
      return await this.putPart(`blobs/${contentId}`, body, '')
    }

    let uploadId: string | null = null
    const receipts: { partNumber: number, etag: string }[] = []
    let partNumber = 0

    for await (const body of this.readParts(parts, sizes)) {
      partNumber++
      const query = `?partNumber=${partNumber}${uploadId ? `&uploadId=${encodeURIComponent(uploadId)}` : ''}`
      const staged = await this.gatewayPut(`blobs/${contentId}${query}`, body)

      if (staged.status === 200 && (staged.body as { status?: string })?.status === 'already_exists') {
        return 'already_exists'
      }

      const receipt = staged.body as { uploadId?: string, etag?: string }
      uploadId = receipt?.uploadId ?? uploadId
      receipts.push({ partNumber, etag: receipt?.etag })
    }

    const committed = await this.gatewayPut(
      `blobs/${contentId}?commit=1`,
      Buffer.from(JSON.stringify({ uploadId, parts: receipts })),
      { counted: false },
    )

    return (committed.body as { status?: string })?.status === 'already_exists' ? 'already_exists' : 'created'
  }

  async putManifest(manifestPath: string, body: Buffer): Promise<void> {
    await this.gatewayPut(manifestPath, body)
  }

  async commit(input: CommitInput): Promise<void> {
    this.assertRunning()

    const response = await this.backupsCloudService.request(
      `/sessions/${this.session.sessionId}/commit` as Endpoint,
      'POST',
      { ...input },
    )

    if (response.status !== 200) {
      throw this.refusal(response)
    }
  }

  private async renew(): Promise<void> {
    const response = await this.backupsCloudService.request(
      `/sessions/${this.session.sessionId}/renew` as Endpoint,
      'POST',
    )

    if (response.status !== 200) {
      // A refused renewal is the end of the session, not a transient failure to retry
      this.stopped = this.refusal(response)
      throw this.stopped
    }

    this.session = this.readSession(response, 200)
  }

  private readSession(response: BackupsProxyResponse, expected = 201): SessionState {
    if (response.status !== expected) {
      throw this.refusal(response)
    }

    const body = response.body as {
      sessionId: string, token: string, gatewayUrl: string, expiresAt: string, maxBytes: number,
    }

    return {
      sessionId: body.sessionId,
      token: body.token,
      gatewayUrl: body.gatewayUrl.replace(/\/+$/, ''),
      expiresAt: new Date(body.expiresAt),
      maxBytes: body.maxBytes,
    }
  }

  private refusal(response: BackupsProxyResponse): BackupSessionRefusedError {
    const body = response.body as { reason?: string, error?: string } | null

    return new BackupSessionRefusedError(body?.reason ?? body?.error, response.status)
  }

  private assertRunning(): void {
    if (this.stopped) {
      throw this.stopped
    }

    if (!this.session) {
      throw new Error('backups.session.not_open')
    }
  }

  private async putPart(path: string, body: Buffer, query: string): Promise<PutOutcome> {
    const response = await this.gatewayPut(`${path}${query}`, body)

    return (response.body as { status?: string })?.status === 'already_exists' ? 'already_exists' : 'created'
  }

  /**
   * One request to the gateway. Every PUT declares a Content-Length — neither storage backend
   * accepts a body of unknown length — which is why a part is materialized before it is sent.
   */
  private async gatewayPut(
    path: string,
    body: Buffer,
    { counted = true }: { counted?: boolean } = {},
  ): Promise<BackupsProxyResponse> {
    const token = await this.currentToken()

    const url = `${this.session.gatewayUrl}/s/${this.session.sessionId}/${path}`

    const response = await this.gatewayFetch('PUT', url, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/octet-stream',
        'Content-Length': String(body.byteLength),
      },
      body: body as unknown as BodyInit,
    })

    const parsed = {
      status: response.status,
      body: await response.json().catch(() => null),
    }

    if (parsed.status === 413 || parsed.status === 403) {
      const code = (parsed.body as { error?: string })?.error ?? 'refused'
      this.stopped = new BackupSessionStoppedError(code)
      throw this.stopped
    }

    if (parsed.status >= 400) {
      throw new Error(`The backup gateway returned ${parsed.status} for ${path}`)
    }

    if (counted) {
      this.transferred += body.byteLength
    }

    return parsed
  }

  /**
   * One request to the gateway, with a connection-level failure named. undici raises every one of
   * them as a bare `fetch failed`, which says neither where the request was going nor what went
   * wrong underneath it.
   */
  private async gatewayFetch(method: string, url: string, init: RequestInit): Promise<Response> {
    try {
      return await fetch(url, init)
    } catch (error) {
      const failure = new OutboundRequestError(requestTarget(method, url), failureReason(error))

      Logger.error(failure.message, 'Backups')

      throw failure
    }
  }

  private async collectParts(source: AsyncIterable<Uint8Array>, sizes: number[]): Promise<Buffer[]> {
    const parts: Buffer[] = []

    for await (const part of this.readParts(source, sizes)) {
      parts.push(part)
    }

    return parts
  }

  /**
   * Re-cuts a byte source into the part sizes the gateway will be given. The source's own chunking
   * is unrelated to it: a file is read in whatever pieces the filesystem hands over, and an
   * encrypted one arrives as sealed chunks that do not line up with part boundaries either.
   */
  private async *readParts(source: AsyncIterable<Uint8Array>, sizes: number[]): AsyncGenerator<Buffer> {
    const iterator = source[Symbol.asyncIterator]()
    let carry: Uint8Array | null = null
    let carryOffset = 0

    for (const size of sizes) {
      const part = Buffer.allocUnsafe(size)
      let filled = 0

      while (filled < size) {
        if (!carry || carryOffset >= carry.length) {
          const next = await iterator.next()
          if (next.done) {
            throw new Error('The file ended before the byte count it was planned with')
          }
          carry = next.value
          carryOffset = 0
        }

        const take = Math.min(size - filled, carry.length - carryOffset)
        part.set(carry.subarray(carryOffset, carryOffset + take), filled)
        carryOffset += take
        filled += take
      }

      yield part
    }
  }
}
