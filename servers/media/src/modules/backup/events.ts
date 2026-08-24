export enum BackupEvents {
  CONFIG_CHANGED = `backup.config.changed`,
}

export type BackupConfigChangedEventPayload = {
  backupConfigId?: string,
}
