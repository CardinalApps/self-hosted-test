import { Injectable } from '@nestjs/common'

/**
 * Carries a restore passphrase from the request that started a restore to the job that runs it,
 * without it ever reaching the database. The job's parameters are a persisted column, so a
 * passphrase put there would outlive the restore in plain text, in a row the Admin app lists.
 *
 * A passphrase is readable exactly once, and does not survive a restart — a restore interrupted by
 * one has to be started again anyway.
 */
@Injectable()
export class RestorePassphraseStore {
  private readonly passphrases = new Map<string, string>()

  put(jobId: string, passphrase: string): void {
    this.passphrases.set(jobId, passphrase)
  }

  take(jobId: string): string | undefined {
    const passphrase = this.passphrases.get(jobId)
    this.passphrases.delete(jobId)

    return passphrase
  }

  has(jobId: string): boolean {
    return this.passphrases.has(jobId)
  }
}
