import { Injectable } from '@nestjs/common'
import {
  CloudService,
  Endpoint,
  HTTPMethod,
  MixedAppEnv,
  fetchAuthAPI,
  getCloudServiceURL,
} from '@cardinalapps/topology/dist/cjs'

import { DatabaseService } from '../database/database.service'
import { OPTIONS } from '../../utils/options'
import { getCurrentMode } from '../../utils/env'
import { outboundHeaders } from '../../utils/cloud'

import { BackupsTokenRefresher } from './backups-token-refresher'
import { BackupsProxyResponse, StorageClass } from './types'

/*
 * The cloud IDP's code for "this account has no approved access to this service yet". The refusal
 * doubles as the queue entry, so the client shows a waiting state rather than a failure.
 */
export const SERVICE_ACCESS_REQUIRED = 'service_access_required'

/**
 * A refusal from the cloud, kept with its HTTP status and error code so the controller can hand the
 * Admin app the real answer — an unapproved account, a suspended one — instead of a flat 500.
 */
export class BackupsCloudError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) {
    super(message)
    this.name = 'BackupsCloudError'
  }
}

export type RegisterBackupInput = {
  instanceId: string,
  name: string,
  encrypted: boolean,
  storageClass: StorageClass,
  argon2Params: Record<string, unknown> | null,
  wrappedKey: string | null,
}

export type RegisteredBackup = {
  backupId: string,
}

/**
 * Every call this server makes to Cardinal's cloud on behalf of backups: minting the credential
 * with the admin's own account token, and then acting as itself with the short-lived tokens the
 * refresher exchanges that credential for.
 */
@Injectable()
export class BackupsCloudService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly tokenRefresher: BackupsTokenRefresher,
  ) {}

  /*
   * Asks the cloud IDP for a long-lived server token, using the admin's cloud JWT as the caller.
   * Raw so refusals keep their status and code.
   *
   * `purpose` names the credential the token is for. The cloud keys server tokens by
   * (user, instance, purpose) and a mint only revokes its own purpose's predecessor, which is
   * what lets this token and the Remote Access token coexist on the same server.
   */
  async mintServerToken(cloudJwt: string): Promise<Response> {
    const instanceId = await this.databaseService.getOption(OPTIONS.INSTANCE_ID.name)

    return await fetchAuthAPI<Response>('/user/server-tokens', 'POST', getCurrentMode() as MixedAppEnv, {
      headers: {
        ...outboundHeaders(),
        Authorization: `Bearer ${cloudJwt}`,
      },
      body: { instanceId: instanceId as string, purpose: 'backups' },
      returnRawResponse: true,
    })
  }

  /**
   * Registers a backup with the backup service, which answers with the ID everything else about
   * this backup is addressed by.
   */
  async registerBackup(input: RegisterBackupInput): Promise<RegisteredBackup> {
    const response = await this.request('/backups', 'POST', input as unknown as Record<string, unknown>)

    if (response.status !== 201) {
      const body = response.body as { message?: string, error?: string, code?: string } | null

      throw new BackupsCloudError(
        body?.message || body?.error || `The backup service returned ${response.status} while registering the backup`,
        response.status,
        body?.code || body?.error,
      )
    }

    return response.body as RegisteredBackup
  }

  /**
   * One call to the backup service, made as this server. Status and body come back untouched: the
   * service's refusals carry the codes the Admin app branches on, and re-mapping them here would
   * flatten that.
   */
  async request(endpoint: Endpoint, method: HTTPMethod, body?: Record<string, unknown>): Promise<BackupsProxyResponse> {
    const token = await this.tokenRefresher.getCurrentToken()
    const url = `${getCloudServiceURL(getCurrentMode() as MixedAppEnv, CloudService.BACKUPS)}${endpoint}`

    const response = await fetch(url, {
      method,
      headers: {
        ...outboundHeaders(),
        Accept: 'application/json',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        Authorization: `Bearer ${token}`,
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    })

    return {
      status: response.status,
      body: await response.json().catch(() => null),
    }
  }
}
