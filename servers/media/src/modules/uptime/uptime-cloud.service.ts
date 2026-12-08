import { Injectable } from '@nestjs/common'
import {
  Endpoint,
  HTTPMethod,
  MixedAppEnv,
  fetchAuthAPI,
  fetchUptimeAPI,
} from '@cardinalapps/topology/dist/cjs'

import { DatabaseService } from '../database/database.service'
import { OPTIONS } from '../../utils/options'
import { getCurrentMode } from '../../utils/env'
import { outboundHeaders } from '../../utils/cloud'

import { UptimeTokenRefresher } from './uptime-token-refresher'

/**
 * A refusal from the cloud, kept with its HTTP status and error code so the controller can hand the
 * Admin app the real answer instead of a flat 500.
 */
export class UptimeCloudError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) {
    super(message)
    this.name = 'UptimeCloudError'
  }
}

// The body of one heartbeat. The interval and grace period travel with every ping so the cloud
// always judges a silence against the settings this server currently holds.
export type UptimePingPayload = {
  instanceId: string,
  serverName: string,
  serverVersion: string,
  pingIntervalSeconds: number,
  gracePeriodSeconds: number,
  recoveryEmail: boolean,
}

export type UptimeIntakeResponse = {
  status: number,
  body: unknown,
}

/**
 * Every call this server makes to Cardinal's cloud on behalf of Uptime: minting and revoking the
 * credential with the admin's own account token, and then the heartbeats it sends as itself with
 * the short-lived tokens the refresher exchanges that credential for.
 */
@Injectable()
export class UptimeCloudService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly tokenRefresher: UptimeTokenRefresher,
  ) {}

  /*
   * Asks the cloud IDP for a long-lived server token, using the admin's cloud JWT as the caller.
   * Raw so refusals keep their status and code.
   *
   * `purpose` names the credential the token is for. The cloud keys server tokens by
   * (user, instance, purpose) and a mint only revokes its own purpose's predecessor, which is what
   * lets this token, the Remote Access token and the backup token coexist on the same server.
   */
  async mintServerToken(cloudJwt: string): Promise<Response> {
    return await fetchAuthAPI<Response>('/user/server-tokens', 'POST', getCurrentMode() as MixedAppEnv, {
      headers: {
        ...outboundHeaders(),
        Authorization: `Bearer ${cloudJwt}`,
      },
      body: { instanceId: await this.instanceId(), purpose: 'uptime' },
      returnRawResponse: true,
    })
  }

  /**
   * Gives this server's Uptime credential back to the cloud IDP. Scoped to the purpose, so the
   * server's other cloud credentials are untouched.
   */
  async revokeServerToken(cloudJwt: string): Promise<Response> {
    return await fetchAuthAPI<Response>(
      `/user/server-tokens/${await this.instanceId()}?purpose=uptime`,
      'DELETE',
      getCurrentMode() as MixedAppEnv,
      {
        headers: {
          ...outboundHeaders(),
          Authorization: `Bearer ${cloudJwt}`,
        },
        returnRawResponse: true,
      },
    )
  }

  /**
   * Sends one heartbeat. Status and body come back untouched: the intake server's refusals carry
   * the codes the caller branches on.
   */
  async ping(payload: UptimePingPayload): Promise<UptimeIntakeResponse> {
    return await this.request('/uptime/ping', 'POST', payload as unknown as Record<string, unknown>)
  }

  /**
   * Tells the intake server that this server is going quiet on purpose, so the silence that follows
   * is not read as an outage.
   */
  async pause(instanceId: string): Promise<UptimeIntakeResponse> {
    return await this.request('/uptime/pause', 'POST', { instanceId })
  }

  /*
   * One call to the intake server, made as this server. A 401 means the access token died mid-use,
   * which one fresh exchange fixes; a second 401 is the credential itself and is handed back.
   */
  private async request(endpoint: Endpoint, method: HTTPMethod, body?: Record<string, unknown>): Promise<UptimeIntakeResponse> {
    let response = await this.send(endpoint, method, await this.tokenRefresher.getCurrentToken(), body)

    if (response.status === 401) {
      this.tokenRefresher.clear()
      response = await this.send(endpoint, method, await this.tokenRefresher.getCurrentToken(), body)
    }

    return {
      status: response.status,
      body: await response.json().catch(() => null),
    }
  }

  private async send(endpoint: Endpoint, method: HTTPMethod, token: string, body?: Record<string, unknown>): Promise<Response> {
    return await fetchUptimeAPI<Response>(endpoint, method, getCurrentMode() as MixedAppEnv, {
      headers: {
        ...outboundHeaders(),
        Authorization: `Bearer ${token}`,
      },
      body,
      returnRawResponse: true,
    })
  }

  private async instanceId(): Promise<string> {
    return await this.databaseService.getOption(OPTIONS.INSTANCE_ID.name) as string
  }
}
