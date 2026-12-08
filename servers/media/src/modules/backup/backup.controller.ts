import {
  BadGatewayException,
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Param,
  Patch,
  Post,
  Req,
  Res,
} from '@nestjs/common'
import { ApiConflictResponse, ApiTags } from '@nestjs/swagger'
import { Response } from 'express'

import { StandardEndpoint } from '../../decorators/StandardEndpoint.decorator'
import { getCardinalTolkienFromHeaders } from '../../utils/jwt'
import { Job } from '../job/job.entity'

import { BackupConfig } from './entities/backup-config.entity'
import { BackupService, BackupStatus, ResetResult, SetupResult } from './backup.service'
import { BackupsAuthError } from './backups-token-refresher'
import { BackupsCloudError } from './backups-cloud.service'
import { CreateBackupConfigDto } from './dtos/CreateBackupConfig.dto'
import { TriggerRestoreDto } from './dtos/TriggerRestore.dto'
import { UpdateBackupConfigDto } from './dtos/UpdateBackupConfig.dto'

const CLOUD_ERRORS = {
  403: ['The cloud account has no approved access to backups, and the request has been queued (code <code>service_access_required</code>)'],
}

@Controller()
@ApiTags('Backups')
export class BackupController {
  constructor(
    private readonly backupService: BackupService,
  ) {}

  /**
   * Sets up a backup. The admin's cloud JWT is required because setting one up
   * issues a long-lived credential from the cloud IDP and registers the backup
   * with the backup service.
   */
  @Post('/backups')
  @StandardEndpoint({
    summary: 'Set up a backup.',
    description: 'Issues this server\'s backup credential from Cardinal Cloud, registers the backup, and saves its schedule. Requires the cloud account JWT header. An encrypted backup returns its recovery kit in the response, which is the only time it can be read.',
    capabilities: ['Backups.Create'],
    cloudUserHeader: true,
    errors: {
      400: ['The cloud account JWT header is missing', 'An encrypted backup was requested without a passphrase'],
      ...CLOUD_ERRORS,
    },
  })
  @ApiConflictResponse({ description: 'This server already has an encrypted backup, or the backup service refused the call (a suspended account, for example).' })
  async createBackupConfig(@Body() dto: CreateBackupConfigDto, @Req() req): Promise<SetupResult> {
    const cloudJwt = getCardinalTolkienFromHeaders(req.headers)

    if (!cloudJwt) {
      throw new BadRequestException('A Cardinal Cloud account token is required to set up a backup.')
    }

    try {
      return await this.backupService.createBackupConfig(dto, cloudJwt)
    } catch (error) {
      throw asHttpError(error)
    }
  }

  @Get('/backups')
  @StandardEndpoint({
    summary: 'Get this server\'s backups.',
    capabilities: ['Backups.Read'],
  })
  async getBackupConfigs(): Promise<BackupConfig[]> {
    return await this.backupService.getBackupConfigs()
  }

  @Get('/backups/:id')
  @StandardEndpoint({
    summary: 'Get a backup.',
    capabilities: ['Backups.Read'],
  })
  async getBackupConfig(@Param('id') id: string): Promise<BackupConfig> {
    return await this.backupService.getBackupConfig(id)
  }

  @Patch('/backups/:id')
  @StandardEndpoint({
    summary: 'Update a backup.',
    description: 'Changes the schedule, the libraries, the sections, or whether the backup is enabled. The storage class and the encryption choice are fixed when the backup is created.',
    capabilities: ['Backups.Update'],
    errors: {
      400: ['The payload changes the storage class or the encryption choice', 'A time of day was set on an hourly schedule'],
    },
  })
  async updateBackupConfig(@Param('id') id: string, @Body() dto: UpdateBackupConfigDto): Promise<BackupConfig> {
    return await this.backupService.updateBackupConfig(id, dto)
  }

  @Delete('/backups/:id')
  @StandardEndpoint({
    summary: 'Delete a backup.',
    description: 'Deletes the backup here and flags its stored data for removal by the backup service.',
    capabilities: ['Backups.Delete'],
  })
  async deleteBackupConfig(@Param('id') id: string): Promise<void> {
    try {
      return await this.backupService.deleteBackupConfig(id)
    } catch (error) {
      throw asHttpError(error)
    }
  }

  @Post('/backups/:id/reset')
  @StandardEndpoint({
    summary: 'Reset a backup.',
    description: 'Returns this server to never having had a backup. The backup service is asked to release the stored data first, and only once it agrees is the local configuration — the schedule, the sections and the key to an encrypted backup — deleted. A backup that has stored something answers with the date its data is scheduled to be removed; one that never finished a run is removed outright and answers with no date.',
    capabilities: ['Backups.Delete'],
    errors: CLOUD_ERRORS,
  })
  @ApiConflictResponse({ description: 'The backup service refused to release the stored data (a suspended account, for example).' })
  async resetBackup(@Param('id') id: string): Promise<ResetResult> {
    try {
      return await this.backupService.resetBackup(id)
    } catch (error) {
      throw asHttpError(error)
    }
  }

  @Get('/backups/:id/status')
  @StandardEndpoint({
    summary: 'Get a backup\'s status.',
    capabilities: ['Backups.Read'],
  })
  async getStatus(@Param('id') id: string): Promise<BackupStatus> {
    return await this.backupService.getStatus(id)
  }

  @Get('/backups/:id/snapshots')
  @StandardEndpoint({
    summary: 'List a backup\'s snapshots.',
    description: 'Answers from the backup service are passed through untouched, including its refusals. The service pages its snapshots and this returns its first page.',
    capabilities: ['Backups.Read'],
  })
  async listSnapshots(@Param('id') id: string, @Res({ passthrough: true }) res: Response): Promise<unknown> {
    let result: { status: number, body: unknown }

    try {
      result = await this.backupService.listSnapshots(id)
    } catch (error) {
      throw asHttpError(error)
    }

    res.status(result.status)

    return result.body
  }

  @Post('/backups/:id/run')
  @StandardEndpoint({
    summary: 'Back up now.',
    description: 'Queues a backup run. Refuses while a run of this backup is already queued or in progress.',
    capabilities: ['Backups.Operate'],
  })
  @ApiConflictResponse({ description: 'A run of this backup is already queued or in progress.' })
  async triggerBackup(@Param('id') id: string): Promise<Job> {
    return await this.backupService.triggerBackup(id)
  }

  @Post('/backups/:id/restore')
  @StandardEndpoint({
    summary: 'Restore a snapshot.',
    description: 'Queues a restore of one snapshot. A passphrase is only needed when this server holds no key for an encrypted backup; it is handed to the restore in memory and never stored.',
    capabilities: ['Backups.Operate'],
  })
  @ApiConflictResponse({ description: 'A run of this backup is already queued or in progress.' })
  async triggerRestore(@Param('id') id: string, @Body() dto: TriggerRestoreDto): Promise<Job> {
    return await this.backupService.triggerRestore(id, dto.snapshotId, dto.passphrase)
  }
}

/*
 * Cloud refusals keep their status and code on the way out: the Admin app tells "waiting on
 * approval" apart from "not allowed" by the code alone, and flattening either into a 500 would take
 * that away.
 */
function asHttpError(error: unknown): unknown {
  if (error instanceof BackupsCloudError) {
    if (error.status === 409) {
      return new ConflictException(error.message)
    }
    if (error.status === 403) {
      return new ForbiddenException({ statusCode: 403, message: error.message, code: error.code })
    }
    return new BadGatewayException(error.message)
  }

  if (error instanceof BackupsAuthError) {
    return new BadRequestException(error.message)
  }

  return error
}
