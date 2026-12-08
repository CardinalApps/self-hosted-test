import * as crypto from 'crypto'
import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { IsNull, LessThan, Repository } from 'typeorm'
import { v4 as uuid } from 'uuid'
import * as ms from 'ms'

import { SessionRefreshToken } from './session-refresh-token.entity'
import { TokenService } from '../token.service'
import { User } from '../../user/user.entity'

// Lets secret scanners recognize a leaked token for what it is
export const REFRESH_TOKEN_PREFIX = 'cms_rt_'

// How long a replaced token may be presented again by a client that lost the answer to its refresh
export const REFRESH_GRACE_MS = ms('60s')

/* How long a session redeemed from a cloud token lasts before the app has to trade a fresh one. That
   trade is the only time this server hears whether the cloud has banned the account or revoked the
   app, so this is how long such a decision can take to arrive. */
export const ABSOLUTE_LIFETIME_MS = ms('7d')

// The idle lifetime when the Session timeout setting is not a duration ('session' or 'memory')
const DEFAULT_IDLE_LIFETIME_MS = ms('30d')

const ENTROPY_BYTES = 32

const MAX_SPEND_ATTEMPTS = 4

export function hashRefreshToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex')
}

type TokenState = {
  createdAt: Date,
  familyStartedAt?: Date | null,
  expiresAt: Date,
  replacedAt?: Date | null,
  revokedAt?: Date | null,
}

export type RefreshDecision = 'rotate' | 'retry' | 'reuse' | 'expired'

/**
 * What a presented refresh token is worth. A live token rotates. A replaced
 * one may be retried within the grace period while its one successor is unused,
 * which swaps that successor for a new one. Anything else about a replaced or
 * revoked token is reuse, and the caller ends the whole family.
 *
 * A token also expires once it is older than the current idle lifetime, so the
 * owner shortening the Session timeout reaches tokens already issued, and every
 * token of a family expires at its absolute lifetime, a retry included.
 */
export function decideRefresh(token: TokenState, successor: TokenState | null, now: Date, idleLifetimeMs: number): RefreshDecision {
  if (token.revokedAt) return 'reuse'
  if (new Date(token.familyStartedAt ?? token.createdAt).getTime() + ABSOLUTE_LIFETIME_MS <= now.getTime()) return 'expired'

  if (token.replacedAt) {
    if (now.getTime() - new Date(token.replacedAt).getTime() > REFRESH_GRACE_MS) return 'reuse'
    if (!successor || successor.replacedAt || successor.revokedAt) return 'reuse'
    return 'retry'
  }

  if (new Date(token.expiresAt).getTime() <= now.getTime()) return 'expired'
  if (new Date(token.createdAt).getTime() + idleLifetimeMs <= now.getTime()) return 'expired'

  return 'rotate'
}

export type StoredRefreshToken = {
  tokenHash: string,
  familyId: string,
  userId: string,
  cardinalId: string | null,
  clientId: string | null,
}

export type SpendResult =
  | { ok: true, token: string }
  | { ok: false, reason: 'reuse' | 'expired' | 'conflict' }

type SessionLink = {
  cardinalId: string | null,
  clientId: string | null,
  familyStartedAt: Date,
}

/**
 * The opaque, rotating refresh tokens of sessions kept by native apps, which
 * send them in the body because they cannot keep this server's cookie.
 */
@Injectable()
export class SessionRefreshTokenService {
  constructor(
    @InjectRepository(SessionRefreshToken)
    private readonly refreshTokenRepository: Repository<SessionRefreshToken>,
    private readonly tokenService: TokenService,
  ) {}

  /**
   * Starts a new session family for the user and returns its first token.
   */
  async issue(user: User, link: Omit<SessionLink, 'familyStartedAt'>): Promise<string> {
    await this.refreshTokenRepository.delete({ expiresAt: LessThan(new Date()) })

    const { token } = await this.insert({ id: user.id } as User, uuid(), { ...link, familyStartedAt: new Date() })
    return token
  }

  /**
   * Looks a presented token up, whatever its state.
   */
  async find(presented: string): Promise<StoredRefreshToken | null> {
    if (typeof presented !== 'string' || !presented.startsWith(REFRESH_TOKEN_PREFIX)) {
      return null
    }

    const row = await this.refreshTokenRepository.findOne({
      where: { tokenHash: hashRefreshToken(presented) },
      relations: { user: true },
    })

    if (!row?.user) {
      return null
    }

    return {
      tokenHash: row.tokenHash,
      familyId: row.familyId,
      userId: row.user.userId,
      cardinalId: row.cardinalId ?? null,
      clientId: row.clientId ?? null,
    }
  }

  /**
   * Spends a token that has passed every other check, and returns its
   * successor. The successor is stored first and only becomes one through a
   * compare-and-set on the presented token, so of two racing refreshes exactly
   * one wins and the other is a retry: a family never has two live tokens.
   */
  async spend(stored: StoredRefreshToken): Promise<SpendResult> {
    const idleLifetimeMs = await this.getIdleLifetimeMs()

    for (let attempt = 0; attempt < MAX_SPEND_ATTEMPTS; attempt++) {
      const token = await this.refreshTokenRepository.findOne({
        where: { tokenHash: stored.tokenHash },
        relations: { user: true },
      })

      if (!token) {
        return { ok: false, reason: 'conflict' }
      }

      const successor = token.successorHash
        ? await this.refreshTokenRepository.findOneBy({ tokenHash: token.successorHash })
        : null
      const now = new Date()
      const decision = decideRefresh(token, successor, now, idleLifetimeMs)

      if (decision === 'reuse') {
        await this.revokeFamily(token.familyId)
        return { ok: false, reason: 'reuse' }
      }

      if (decision === 'expired') {
        return { ok: false, reason: 'expired' }
      }

      const next = await this.insert(token.user, token.familyId, {
        cardinalId: token.cardinalId ?? null,
        clientId: token.clientId ?? null,
        familyStartedAt: token.familyStartedAt ?? token.createdAt,
      })
      const discard = () => this.refreshTokenRepository.delete({ tokenHash: next.tokenHash })

      if (decision === 'rotate') {
        const claimed = await this.refreshTokenRepository.update(
          { tokenHash: token.tokenHash, replacedAt: IsNull(), revokedAt: IsNull() },
          { replacedAt: now, successorHash: next.tokenHash },
        )

        if (claimed.affected === 1) {
          return { ok: true, token: next.token }
        }

        await discard()
        continue
      }

      const moved = await this.refreshTokenRepository.update(
        { tokenHash: token.tokenHash, successorHash: successor.tokenHash },
        { successorHash: next.tokenHash },
      )

      if (moved.affected !== 1) {
        await discard()
        continue
      }

      // The successor the retry replaces must still be unused; if it was used, someone else holds the family
      const withdrawn = await this.refreshTokenRepository.update(
        { tokenHash: successor.tokenHash, replacedAt: IsNull(), revokedAt: IsNull() },
        { revokedAt: now },
      )

      if (withdrawn.affected !== 1) {
        await this.revokeFamily(token.familyId)
        return { ok: false, reason: 'reuse' }
      }

      return { ok: true, token: next.token }
    }

    return { ok: false, reason: 'conflict' }
  }

  async revokeFamily(familyId: string): Promise<void> {
    await this.refreshTokenRepository.update(
      { familyId, revokedAt: IsNull() },
      { revokedAt: new Date() },
    )
  }

  // The Session timeout setting, which the cookie sessions follow too
  private async getIdleLifetimeMs(): Promise<number> {
    return await this.tokenService.getRefreshCookieMaxAge() ?? DEFAULT_IDLE_LIFETIME_MS
  }

  private async insert(user: User, familyId: string, link: SessionLink): Promise<{ token: string, tokenHash: string }> {
    const token = REFRESH_TOKEN_PREFIX + crypto.randomBytes(ENTROPY_BYTES).toString('base64url')
    const tokenHash = hashRefreshToken(token)

    await this.refreshTokenRepository.insert({
      tokenHash,
      familyId,
      user: { id: user.id } as User,
      cardinalId: link.cardinalId,
      clientId: link.clientId,
      familyStartedAt: link.familyStartedAt,
      expiresAt: new Date(Date.now() + await this.getIdleLifetimeMs()),
    })

    return { token, tokenHash }
  }
}
