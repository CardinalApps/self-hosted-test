import { Injectable, Logger } from '@nestjs/common'
import jwtDecode from 'jwt-decode'
import { fetchAuthAPI, MixedAppEnv } from '@cardinalapps/topology/dist/cjs'

import { DatabaseService } from '../database/database.service'
import { OPTIONS } from '../../utils/options'
import { getCurrentMode } from '../../utils/env'
import { outboundHeaders } from '../../utils/cloud'

// How much lifetime an access token must have left to be reused
const REFRESH_THRESHOLD_MS = 10 * 60 * 1000

/**
 * The cloud IDP has definitively rejected the stored invitations server token
 * (revoked or expired). Retrying cannot help, so the caller must surface it and
 * stop. Transient failures (cloud unreachable, 5xx) throw plain Errors instead.
 */
export class InvitationsAuthError extends Error {
  constructor(message: string, readonly code?: string) {
    super(message)
    this.name = 'InvitationsAuthError'
  }
}

// The cloud refused the stored credential itself, as opposed to there being none
export const INVITATIONS_CREDENTIAL_REFUSED = 'invitations_credential_refused'

// What re-establishes the credential: a create is the only path that mints one
export const RESTORE_MESSAGE = 'The server owner restores it by creating an invitation while signed in with their Cardinal account.'

/**
 * Holds the short-lived cloud access token that authenticates this server to the
 * invitations endpoints, minting a fresh one from the stored long-lived server
 * token whenever less than 10 minutes remain.
 */
@Injectable()
export class InvitationsTokenRefresher {
  private accessToken: string | null = null
  private rejectedServerToken: string | null = null

  constructor(
    private readonly databaseService: DatabaseService,
  ) {}

  /**
   * Returns a cloud access token with at least 10 minutes of life left,
   * refreshing via the cloud IDP when needed.
   */
  async getCurrentToken(): Promise<string> {
    if (this.accessToken && this.expiresInMs(this.accessToken) > REFRESH_THRESHOLD_MS) {
      return this.accessToken
    }

    return await this.refresh()
  }

  /**
   * Whether this server holds an invitations credential at all.
   */
  async hasServerToken(): Promise<boolean> {
    return !!await this.databaseService.getOption(OPTIONS.INVITATIONS_SERVER_TOKEN.name)
  }

  /**
   * Stores a freshly minted server token, discarding any access token the old
   * credential produced.
   */
  async storeServerToken(serverToken: string): Promise<void> {
    await this.databaseService.saveOption(OPTIONS.INVITATIONS_SERVER_TOKEN.name, serverToken)
    this.clear()
  }

  /**
   * Deletes the stored credential and the access token it produced.
   */
  async deleteServerToken(): Promise<void> {
    await this.databaseService.saveOption(OPTIONS.INVITATIONS_SERVER_TOKEN.name, '')
    this.clear()
  }

  /**
   * Deletes the stored credential if it is the one the cloud last refused. One that was stored
   * since then is left alone, so a caller late to the refusal cannot delete its replacement.
   */
  async discardRejectedServerToken(): Promise<void> {
    const rejected = this.rejectedServerToken
    this.rejectedServerToken = null

    if (rejected && rejected === await this.databaseService.getOption(OPTIONS.INVITATIONS_SERVER_TOKEN.name)) {
      await this.deleteServerToken()
    }
  }

  clear(): void {
    this.accessToken = null
  }

  private async refresh(): Promise<string> {
    const serverToken = await this.databaseService.getOption(OPTIONS.INVITATIONS_SERVER_TOKEN.name)

    if (!serverToken) {
      throw new InvitationsAuthError(`No invitations credential is stored on this server. ${RESTORE_MESSAGE}`)
    }

    let response
    try {
      response = await fetchAuthAPI<Response>('/auth/server-refresh', 'POST', getCurrentMode() as MixedAppEnv, {
        headers: outboundHeaders(),
        body: { token: serverToken as string },
        returnRawResponse: true,
      })
    } catch (err) {
      throw new Error(`Cloud IDP unreachable while refreshing the invitations token: ${err}`)
    }

    if (response.status === 401) {
      this.rejectedServerToken = serverToken as string
      throw new InvitationsAuthError(
        `Cardinal's cloud no longer accepts this server's invitations credential. ${RESTORE_MESSAGE}`,
        INVITATIONS_CREDENTIAL_REFUSED,
      )
    }

    if (response.status !== 200) {
      throw new Error(`Cloud IDP returned ${response.status} while refreshing the invitations token`)
    }

    const body = await response.json().catch(() => null)

    if (!body?.JWT) {
      throw new Error('Cloud IDP did not return a token while refreshing the invitations token')
    }

    Logger.debug('Refreshed the invitations cloud access token', 'Invitations')
    this.accessToken = body.JWT

    return body.JWT
  }

  // ms until the given JWT expires; 0 for undecodable tokens
  private expiresInMs(token: string): number {
    try {
      const { exp } = jwtDecode<{ exp: number }>(token)
      return exp * 1000 - Date.now()
    } catch {
      return 0
    }
  }
}
