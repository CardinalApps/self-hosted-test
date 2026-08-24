import { IsOptional, IsString } from 'class-validator'

export class TriggerRestoreDto {
  @IsString()
  snapshotId: string

  /*
   * Only needed when this server holds no root key for the backup — a restore onto a fresh
   * instance. It is handed to the job in memory and never written to the job's parameters.
   */
  @IsOptional()
  @IsString()
  passphrase?: string
}
