import * as crypto from 'crypto'
import { Injectable, Logger } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'

import { PersonalAccessToken } from './personal-access-token.entity'
import { PatAlertService } from './pat-alert.service'

import { UserService } from '../user.service'
import { User } from '../user.entity'
import { PERSONAL_ACCESS_TOKEN_PREFIX } from '../../../utils/jwt'

const ENTROPY_BYTES = 32

@Injectable()
export class PersonalAccessTokenService {
  constructor(
    @InjectRepository(PersonalAccessToken)
    private readonly personalAccessTokenRepository: Repository<PersonalAccessToken>,
    private readonly userService: UserService,
    private readonly patAlertService: PatAlertService,
  ) {}

  generateSecret(): string {
    return PERSONAL_ACCESS_TOKEN_PREFIX + crypto.randomBytes(ENTROPY_BYTES).toString('base64url')
  }

  hashSecret(secret: string): string {
    return crypto.createHash('sha256').update(secret).digest('hex')
  }

  isExpired(token: Pick<PersonalAccessToken, 'expiresAt'>): boolean {
    if (!token?.expiresAt) {
      return false
    }

    return new Date(token.expiresAt).getTime() <= Date.now()
  }

  /**
   * Resolves the secret a client presented into a live token, with its owner
   * and their roles loaded the same way a JWT session loads them. Returns null
   * for anything that should not authenticate: unknown, revoked or expired.
   */
  async resolveActiveToken(secret: string): Promise<PersonalAccessToken | null> {
    const token = await this.personalAccessTokenRepository.findOne({
      where: {
        tokenHash: this.hashSecret(secret),
      },
      relations: {
        user: {
          roles: true,
        },
      },
    })

    if (!token || this.isExpired(token)) {
      return null
    }

    return token
  }

  /**
   * Records that a token was used. Failures are swallowed: this is bookkeeping
   * and must never turn a good request into a failed one.
   */
  async touchLastUsed(tokenId: string): Promise<void> {
    try {
      await this.personalAccessTokenRepository.update({ tokenId }, { lastUsedAt: new Date() })
    } catch (error) {
      Logger.warn(`Could not record use of a personal access token: ${error?.message}`, 'PersonalAccessToken')
    }
  }

  async listForUser(userId: string): Promise<PersonalAccessToken[]> {
    return await this.personalAccessTokenRepository.find({
      where: {
        user: { userId },
      },
      order: {
        createdAt: 'DESC',
      },
    })
  }

  async getForUser(userId: string, tokenId: string): Promise<PersonalAccessToken | null> {
    return await this.personalAccessTokenRepository.findOne({
      where: {
        tokenId,
        user: { userId },
      },
    })
  }

  /**
   * Issues a token for a user and returns the plaintext secret alongside it.
   * This is the only moment the secret exists outside the client's hands.
   */
  async create(owner: User, label: string, expiresAt: Date | null, createdBy: User): Promise<{
    token: PersonalAccessToken,
    secret: string,
  }> {
    const secret = this.generateSecret()

    const token = await this.personalAccessTokenRepository.save({
      tokenHash: this.hashSecret(secret),
      label,
      expiresAt: expiresAt ?? null,
      user: owner,
    })

    if (owner.cardinalId) {
      this.alertCloudUser(owner, label, createdBy)
    }

    return { token, secret }
  }

  /**
   * Revoking is a soft delete, so a token that was used stays on the record.
   */
  async revoke(userId: string, tokenId: string): Promise<boolean> {
    const token = await this.getForUser(userId, tokenId)

    if (!token) {
      return false
    }

    const result = await this.personalAccessTokenRepository.softDelete({ tokenId })

    return !!result.affected
  }

  /**
   * The owner of a cloud-linked account is told when someone mints a token
   * against it. Nothing here may block or fail the creation itself.
   */
  private alertCloudUser(owner: User, label: string, createdBy: User): void {
    try {
      this.patAlertService
        .notifyCloudUser({
          cardinalId: owner.cardinalId,
          label,
          createdByUsername: createdBy?.username ?? '',
        })
        .catch((error) => {
          Logger.warn(`Could not alert the cloud account of a new token: ${error?.message}`, 'PersonalAccessToken')
        })
    } catch (error) {
      Logger.warn(`Could not alert the cloud account of a new token: ${error?.message}`, 'PersonalAccessToken')
    }
  }

  async getUser(userId: string): Promise<User | null> {
    return await this.userService.getUserByLocalId(userId)
  }

  /**
   * The shape a token takes in an API response. The hash never appears here,
   * and neither does the secret.
   */
  toPublicShape(token: PersonalAccessToken): {
    tokenId: string,
    label: string,
    expiresAt: Date | null,
    lastUsedAt: Date | null,
    createdAt: Date,
  } {
    return {
      tokenId: token.tokenId,
      label: token.label,
      expiresAt: token.expiresAt ?? null,
      lastUsedAt: token.lastUsedAt ?? null,
      createdAt: token.createdAt,
    }
  }
}
