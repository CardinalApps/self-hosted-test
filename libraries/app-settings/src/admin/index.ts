import { SERVER_NAME_SLUG, serverNameFactory } from './server_name'
import { MAX_RATING_SLUG, maxRatingFactory } from './max_rating'
import { ENABLE_HALF_RATINGS_SLUG, enableHalfRatingsFactory } from './enable_half_ratings'
import { ENABLE_POPULARITY_DATA_POOL_SLUG, enablePopularityDataPoolFactory } from './enable_popularity_data_pool'
import { INACTIVE_SESSION_TIMEOUT_SLUG, inactiveSessionTimeoutFactory } from './inactive_session_timeout'
import { ENABLE_REMOTE_ACCESS_SLUG, enableRemoteAccessFactory } from './enable_remote_access'
import { ENABLE_REMOTE_ACCESS_DIRECT_SLUG, enableRemoteAccessDirectFactory } from './enable_remote_access_direct'
import { ENABLE_REMOTE_ACCESS_RELAY_SLUG, enableRemoteAccessRelayFactory } from './enable_remote_access_relay'
import { ENABLE_REMOTE_ACCESS_UPNP_SLUG, enableRemoteAccessUpnpFactory } from './enable_remote_access_upnp'
import { ENABLE_CLOUD_BACKUPS_SLUG, enableCloudBackupsFactory } from './enable_cloud_backups'
import { ENABLE_CLOUD_BACKUPS_MUSIC_SLUG, enableCloudBackupsMusicFactory } from './enable_cloud_backups_music'
import { ENABLE_CLOUD_BACKUPS_PHOTOS_SLUG, enableCloudBackupsPhotosFactory } from './enable_cloud_backups_photos'
import { CLOUD_ACCOUNTS_CAN_JOIN_SLUG, cloudAccountsCanJoinFactory } from './cloud_accounts_can_join'
import { ENABLE_BACKUP_UPLOAD_LIMIT_SLUG, enableBackupUploadLimitFactory } from './enable_backup_upload_limit'
import { BACKUP_UPLOAD_LIMIT_MB_PER_SECOND_SLUG, backupUploadLimitFactory } from './backup_upload_limit_mb_per_second'
import { ENABLE_UPTIME_SLUG, enableUptimeFactory } from './enable_uptime'
import { UPTIME_PING_INTERVAL_SLUG, uptimePingIntervalFactory } from './uptime_ping_interval'
import { UPTIME_GRACE_PERIOD_SLUG, uptimeGracePeriodFactory } from './uptime_grace_period'
import { UPTIME_RECOVERY_EMAIL_SLUG, uptimeRecoveryEmailFactory } from './uptime_recovery_email'

export const adminFields = {
  [SERVER_NAME_SLUG]: serverNameFactory,
  [MAX_RATING_SLUG]: maxRatingFactory,
  [ENABLE_HALF_RATINGS_SLUG]: enableHalfRatingsFactory,
  [ENABLE_POPULARITY_DATA_POOL_SLUG]: enablePopularityDataPoolFactory,
  [INACTIVE_SESSION_TIMEOUT_SLUG]: inactiveSessionTimeoutFactory,
  [ENABLE_REMOTE_ACCESS_SLUG]: enableRemoteAccessFactory,
  [ENABLE_REMOTE_ACCESS_DIRECT_SLUG]: enableRemoteAccessDirectFactory,
  [ENABLE_REMOTE_ACCESS_RELAY_SLUG]: enableRemoteAccessRelayFactory,
  [ENABLE_REMOTE_ACCESS_UPNP_SLUG]: enableRemoteAccessUpnpFactory,
  [ENABLE_CLOUD_BACKUPS_SLUG]: enableCloudBackupsFactory,
  [ENABLE_CLOUD_BACKUPS_MUSIC_SLUG]: enableCloudBackupsMusicFactory,
  [ENABLE_CLOUD_BACKUPS_PHOTOS_SLUG]: enableCloudBackupsPhotosFactory,
  [CLOUD_ACCOUNTS_CAN_JOIN_SLUG]: cloudAccountsCanJoinFactory,
  [ENABLE_BACKUP_UPLOAD_LIMIT_SLUG]: enableBackupUploadLimitFactory,
  [BACKUP_UPLOAD_LIMIT_MB_PER_SECOND_SLUG]: backupUploadLimitFactory,
  [ENABLE_UPTIME_SLUG]: enableUptimeFactory,
  [UPTIME_PING_INTERVAL_SLUG]: uptimePingIntervalFactory,
  [UPTIME_GRACE_PERIOD_SLUG]: uptimeGracePeriodFactory,
  [UPTIME_RECOVERY_EMAIL_SLUG]: uptimeRecoveryEmailFactory,
}
