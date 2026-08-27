import { Injectable, Logger } from '@nestjs/common'

import { DatabaseService } from '../../database/database.service'
import { SettingsService } from '../../settings/settings.service'
import { OPTIONS } from '../../../utils/options'
import { CardinalApp } from '../../../utils/apps'

/**
 * Everything the cloud is told about a newly created token. The secret is not
 * on this list and must never be added to it.
 */
export type PatAlertPayload = {
  instanceId: string,
  serverName: string,
  label: string,
  createdByUsername: string,
  cardinalId: string,
}

/**
 * Tells a cloud-linked user that a personal access token was created against
 * their account on this server.
 *
 * The real delivery is a cloud call that does not exist yet, so for now this
 * only logs. Callers must treat it as best-effort — token creation succeeds
 * whether or not the owner is ever told.
 */
@Injectable()
export class PatAlertService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly settingsService: SettingsService,
  ) {}

  async notifyCloudUser(details: {
    cardinalId: string,
    label: string,
    createdByUsername: string,
  }): Promise<void> {
    const payload = await this.buildPayload(details)

    Logger.log(
      `Personal access token "${payload.label}" created for Cardinal account ${payload.cardinalId} `
      + `on "${payload.serverName}" (${payload.instanceId}) by ${payload.createdByUsername}.`,
      'PatAlert',
    )
  }

  private async buildPayload(details: {
    cardinalId: string,
    label: string,
    createdByUsername: string,
  }): Promise<PatAlertPayload> {
    const instanceId = await this.databaseService.getOption(OPTIONS.INSTANCE_ID.name) as string
    const serverName = await this.settingsService.get(CardinalApp.ADMIN, 'server_name') as string

    return {
      instanceId: instanceId || '',
      serverName: serverName || '',
      label: details.label,
      createdByUsername: details.createdByUsername,
      cardinalId: details.cardinalId,
    }
  }
}
