import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { LessThan, QueryFailedError, Repository } from 'typeorm'

import { RedeemedCloudToken } from './redeemed-cloud-token.entity'

// A unique index refusing the row, as Postgres and SQLite each name it
const UNIQUE_VIOLATION_CODES = ['23505', 'SQLITE_CONSTRAINT_UNIQUE']

/**
 * Remembers which cloud access tokens have been redeemed. The ledger is a
 * table rather than memory so that a restart inside a token's five minutes
 * does not make it redeemable again, and the unique index is what makes two
 * concurrent redemptions of one token produce exactly one winner.
 */
@Injectable()
export class RedeemedCloudTokenService {
  constructor(
    @InjectRepository(RedeemedCloudToken)
    private readonly redeemedTokenRepository: Repository<RedeemedCloudToken>,
  ) {}

  /**
   * Records the token's `jti` until the token expires. Resolves false when it
   * had already been recorded.
   */
  async redeemOnce(jti: string, expiresAt: Date): Promise<boolean> {
    await this.redeemedTokenRepository.delete({ expiresAt: LessThan(new Date()) })

    try {
      await this.redeemedTokenRepository.insert({ jti, expiresAt })
      return true
    } catch (error) {
      if (error instanceof QueryFailedError && UNIQUE_VIOLATION_CODES.includes(error.driverError?.code)) {
        return false
      }

      throw error
    }
  }
}
