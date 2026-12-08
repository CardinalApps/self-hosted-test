import { Injectable, Logger } from '@nestjs/common'
import { Endpoint, HTTPMethod, MixedAppEnv, fetchAuthAPI } from '@cardinalapps/topology/dist/cjs'

import { DatabaseService } from '../database/database.service'
import { OPTIONS } from '../../utils/options'
import { getCurrentMode } from '../../utils/env'
import { authAPI, outboundHeaders } from '../../utils/cloud'
import { INSTANCE_MISMATCH, SIGN_IN_AGAIN_MESSAGE } from '../../utils/cloudRefusal'

import { InvitationsAuthError, InvitationsTokenRefresher } from './invitations-token-refresher'

/**
 * A cloud invitation, as the cloud describes it. `status` is derived there and
 * never stored here.
 */
export type CloudInvitation = {
  invitationId: string,
  /* A direct invitation reaches its one target by email, so it has no code and no link: both are
     absent from every response describing one. */
  shortcode?: string,
  url?: string,
  targetPublicUserId?: string | null,
  instanceId: string,
  role: string,
  expiresAt: string,
  status: 'active' | 'bound' | 'claimed' | 'expired' | 'revoked',
  createdByUserId?: string,
  boundUserId?: string | null,
  boundAt?: string | null,
  claimedByUserId?: string | null,
  claimedAt?: string | null,
  revokedAt?: string | null,
  createdAt: string,
}

/**
 * Machine-readable refusals the cloud sends back, which callers branch on.
 */
export const CLOUD_INVITATION_CODE = {
  NO_VALID_INVITATION: 'no_valid_invitation',
  DAILY_INVITATION_LIMIT: 'daily_invitation_limit',
  TARGET_UNAVAILABLE: 'target_unavailable',
} as const

// Statuses that mean the cloud is having a bad day rather than refusing this particular call
const UNAVAILABLE_STATUSES = [408, 429]

/**
 * A failed call to the cloud's invitation endpoints. `cloudAnswered` carries the
 * one distinction callers need: a refusal is a verdict, an outage is not, and a
 * sign-in that treats the second as the first turns a bad minute into a locked
 * door.
 */
export class CloudInvitationError extends Error {
  constructor(
    message: string,
    readonly cloudAnswered: boolean,
    readonly status?: number,
    readonly code?: string,
  ) {
    super(message)
    this.name = 'CloudInvitationError'
  }
}

type CloudResponse = {
  status: number,
  body: Record<string, unknown> | Array<unknown> | null,
}

/**
 * Every call this server makes to Cardinal's cloud about invitations: minting
 * the credential with the owner's own account token, and then acting as itself
 * with the short-lived tokens the refresher exchanges that credential for.
 *
 * Invitations live only in the cloud. Nothing here is mirrored locally, so this
 * service is the whole of what this server knows about them.
 */
@Injectable()
export class CloudInvitationService {
  /*
   * Minting, replacing and forgetting the credential run one at a time. The cloud keeps one
   * credential per purpose and every mint revokes the one before it, so two that overlap leave the
   * loser's revoked token free to be the one stored.
   */
  private credentialChanges: Promise<unknown> = Promise.resolve()

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly tokenRefresher: InvitationsTokenRefresher,
  ) {}

  /**
   * Whether this server already holds an invitations credential.
   */
  async hasServerToken(): Promise<boolean> {
    return await this.tokenRefresher.hasServerToken()
  }

  /**
   * Mints and stores the invitations credential using the caller's cloud JWT,
   * unless one is already stored. The cloud only issues it to the account that
   * claimed this server.
   */
  async ensureServerToken(cloudJwt: string): Promise<void> {
    await this.oneAtATime(() => this.mintIfMissing(cloudJwt))
  }

  /**
   * Replaces a credential the cloud has refused with a new one minted with the
   * caller's cloud JWT. A caller whose refusal was already dealt with by
   * another finds the replacement stored and mints nothing.
   */
  async replaceRefusedServerToken(cloudJwt: string): Promise<void> {
    await this.oneAtATime(async () => {
      await this.tokenRefresher.discardRejectedServerToken()
      await this.mintIfMissing(cloudJwt)
    })
  }

  /**
   * Forgets the invitations credential, first revoking it in the cloud when a
   * cloud JWT that may do so is given. The revoke is best-effort: the
   * credential is forgotten here whatever the cloud answers.
   */
  async forgetServerToken(cloudJwt?: string): Promise<void> {
    await this.oneAtATime(async () => {
      if (cloudJwt && await this.tokenRefresher.hasServerToken()) {
        await this.revokeServerToken(cloudJwt)
      }

      await this.tokenRefresher.deleteServerToken()
    })
  }

  private async revokeServerToken(cloudJwt: string): Promise<void> {
    try {
      const instanceId = await this.databaseService.getOption(OPTIONS.INSTANCE_ID.name)
      const response = await fetchAuthAPI<Response>(`/user/server-tokens/${instanceId}?purpose=invitations`, 'DELETE', getCurrentMode() as MixedAppEnv, {
        headers: {
          ...outboundHeaders(),
          Authorization: `Bearer ${cloudJwt}`,
        },
        returnRawResponse: true,
      })

      if (response.status !== 204) {
        Logger.warn(`The cloud IDP returned ${response.status} when asked to revoke the invitations credential`, 'Invitations')
      }
    } catch (err) {
      Logger.warn(`Could not revoke the invitations credential with the cloud IDP: ${err}`, 'Invitations')
    }
  }

  private oneAtATime<T>(change: () => Promise<T>): Promise<T> {
    const result = this.credentialChanges.then(change, change)
    this.credentialChanges = result.catch(() => undefined)
    return result
  }

  private async mintIfMissing(cloudJwt: string): Promise<void> {
    if (await this.tokenRefresher.hasServerToken()) {
      return
    }

    const instanceId = await this.databaseService.getOption(OPTIONS.INSTANCE_ID.name)

    let response: Response
    try {
      response = await fetchAuthAPI<Response>('/user/server-tokens', 'POST', getCurrentMode() as MixedAppEnv, {
        headers: {
          ...outboundHeaders(),
          Authorization: `Bearer ${cloudJwt}`,
        },
        body: { instanceId: instanceId as string, purpose: 'invitations' },
        returnRawResponse: true,
      })
    } catch (err) {
      throw new CloudInvitationError(`The Cardinal cloud could not be reached: ${err}`, false)
    }

    const body = await response.json().catch(() => null)

    if (response.status === 201 && body?.serverToken) {
      await this.tokenRefresher.storeServerToken(body.serverToken)
      return
    }

    if (response.status === 403) {
      throw new CloudInvitationError(
        body?.code === INSTANCE_MISMATCH
          ? SIGN_IN_AGAIN_MESSAGE
          : 'Only the owner of this server can set up invitations, and it only has to be done once.',
        true,
        403,
        body?.code,
      )
    }

    throw new CloudInvitationError(
      body?.message || `Cloud IDP returned ${response.status} while issuing an invitations credential`,
      response.status < 500 && !UNAVAILABLE_STATUSES.includes(response.status),
      response.status,
      body?.code,
    )
  }

  /**
   * Creates a single-use invitation for this server.
   */
  async create(input: { role: string, expiresAt: string, targetPublicUserId?: string }): Promise<CloudInvitation> {
    const response = await this.request('/invitations', 'POST', input)

    if (response.status !== 201) {
      throw this.refusal(response, 'creating an invitation')
    }

    return response.body as CloudInvitation
  }

  /**
   * Lists this server's invitations, newest first.
   */
  async list(status?: string): Promise<CloudInvitation[]> {
    const response = await this.request(
      (status ? `/invitations?status=${encodeURIComponent(status)}` : '/invitations') as Endpoint,
      'GET',
    )

    if (response.status !== 200) {
      throw this.refusal(response, 'listing invitations')
    }

    return (response.body as CloudInvitation[]) || []
  }

  /**
   * Revokes an invitation. Returns false when the cloud holds no such
   * invitation for this server.
   */
  async revoke(invitationId: string): Promise<boolean> {
    const response = await this.request(`/invitations/${encodeURIComponent(invitationId)}` as Endpoint, 'DELETE')

    if (response.status === 404) {
      return false
    }

    if (response.status !== 204 && response.status !== 200) {
      throw this.refusal(response, 'revoking an invitation')
    }

    return true
  }

  /**
   * Burns the invitation bound to this cloud user and returns the role it
   * grants.
   */
  async claim(cloudUserId: string): Promise<{ role: string }> {
    const response = await this.request('/invitations/claim', 'POST', {
      userId: cloudUserId,
    })

    if (response.status !== 200) {
      throw this.refusal(response, 'claiming an invitation')
    }

    return response.body as { role: string }
  }

  /*
   * One call to the cloud, made as this server. Everything that can go wrong on
   * the way — no credential, a credential the cloud has stopped honouring, an
   * unreachable cloud — arrives as a CloudInvitationError so callers only ever
   * have one error shape to read.
   */
  private async request(endpoint: Endpoint, method: HTTPMethod, body?: Record<string, unknown>): Promise<CloudResponse> {
    let token: string

    try {
      token = await this.tokenRefresher.getCurrentToken()
    } catch (error) {
      if (error instanceof InvitationsAuthError) {
        throw new CloudInvitationError(error.message, true, 401, error.code)
      }

      throw new CloudInvitationError('The Cardinal cloud could not be reached.', false)
    }

    let response: Response
    try {
      response = await authAPI<Response>(endpoint, method, {
        JWT: token,
        body: body as Record<string, string>,
        returnRawResponse: true,
      })
    } catch (err) {
      throw new CloudInvitationError(`The Cardinal cloud could not be reached: ${err}`, false)
    }

    return {
      status: response.status,
      body: await response.json().catch(() => null),
    }
  }

  // Turns a refused call into the error shape callers branch on
  private refusal(response: CloudResponse, doing: string): CloudInvitationError {
    const body = response.body as { message?: string, code?: string } | null
    const unavailable = response.status >= 500 || UNAVAILABLE_STATUSES.includes(response.status)

    return new CloudInvitationError(
      unavailable
        ? 'The Cardinal cloud could not be reached.'
        : body?.message || `The Cardinal cloud returned ${response.status} while ${doing}`,
      !unavailable,
      response.status,
      body?.code,
    )
  }
}
