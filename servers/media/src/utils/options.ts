type Option = {
  name: string,
  default: string | boolean | null | undefined,
}

/**
 * Reads a boolean option, where the row not existing yet counts as the given
 * default. Options are stored as strings and `getOption` returns null for a
 * missing row, so every caller would otherwise repeat this coercion.
 */
export function isOptionEnabled(value: unknown, whenUnset = false): boolean {
  if (value === null || value === undefined || value === '') {
    return whenUnset
  }

  return value === true || value === 'true'
}

// FIXME move this to the db service
export const OPTIONS = {
  DATABASE_VERSION: <Option>{
    name: 'database_version',
    default: null,
  },
  FIRST_TIME_SETUP_DONE: <Option>{
    name: 'first_time_setup_done',
    default: false,
  },
  // Marks the one-shot backfill of photo dates that the timezone offset bug
  // skewed. Set once the backfill has finished, and never cleared, so the scan
  // costs one pass over the photo table across the life of the install
  PHOTO_TAKEN_AT_TIMEZONE_REPAIR_DONE: <Option>{
    name: 'photo_taken_at_timezone_repair_done',
    default: false,
  },
  // This assumes the user is running the stable release
  CURRENT_CONTAINER_VERSION: <Option>{
    name: 'current_container_released_at',
    default: undefined,
  },
  LAST_CHECKED_FOR_UPDATES_AT: <Option>{
    name: 'last_checked_for_updates_at',
    default: undefined,
  },
  INSTALLED_AT: <Option>{
    name: 'installed_at',
    default: undefined,
  },
  INSTANCE_ID: <Option>{
    name: 'instance_id',
    default: undefined,
  },
  // The UTC day (YYYY-MM-DD) the telemetry census was last attempted, so a
  // restart cannot turn one census a day into one per boot
  TELEMETRY_CENSUS_SENT_ON: <Option>{
    name: 'telemetry_census_sent_on',
    default: undefined,
  },
  CLAIMED_AT: <Option>{
    name: 'claimed_at',
    default: undefined,
  },
  CLAIM_ID: <Option>{
    name: 'claim_id',
    default: undefined,
  },
  // Remote Access (the "Connect" feature). Opt-in via the Admin app.
  CONNECT_ENABLED: <Option>{
    name: 'connect_enabled',
    default: false,
  },
  // Long-lived credential issued by the cloud IDP; exchanged for short-lived
  // access tokens that authenticate the WSS control channel
  CONNECT_SERVER_TOKEN: <Option>{
    name: 'connect_server_token',
    default: undefined,
  },
  // base64 of 32 bytes, assigned by the Remote Access Server on registration
  CONNECT_SIGNING_KEY: <Option>{
    name: 'connect_signing_key',
    default: undefined,
  },
  // The Cardinal-assigned hostname (Path 2), e.g. <instanceId>.connect.cardinalapps.host
  CONNECT_HOSTNAME: <Option>{
    name: 'connect_hostname',
    default: undefined,
  },
  CONNECT_TLS_CERT_PEM: <Option>{
    name: 'connect_tls_cert_pem',
    default: undefined,
  },
  CONNECT_TLS_KEY_PEM: <Option>{
    name: 'connect_tls_key_pem',
    default: undefined,
  },
  // The relay hostname the Remote Access Server advertises on registration; unset falls back to
  // CONNECT_RELAY_HOST. Display-only: it names the relay in the Admin app
  CONNECT_RELAY_HOST: <Option>{
    name: 'connect_relay_host',
    default: undefined,
  },
  // User-provided FQDN (Path 1); null/unset for Path 2
  CONNECT_BYO_HOSTNAME: <Option>{
    name: 'connect_byo_hostname',
    default: undefined,
  },
  // The externally reachable port reported in `register`. Written by the
  // PortMapper on a successful mapping; falls back to the server's own
  // listening port when unset
  CONNECT_PUBLIC_PORT: <Option>{
    name: 'connect_public_port',
    default: undefined,
  },
  // The external port the Remote Access Server's probe proved this server answers on, when it is
  // not the advertised one. Only ever 443 today, which is what lets the direct URL drop its port.
  // Assigned by the cloud; unset means the advertised port is the only one anything reached
  CONNECT_VERIFIED_EXTERNAL_PORT: <Option>{
    name: 'connect_verified_external_port',
    default: undefined,
  },
  // The vanity hostname the Remote Access Server's certificate covers, once the owner's chosen name
  // is live. Preferred over the assigned hostname everywhere this server names itself.
  // Assigned by the cloud; unset means no vanity name is live and the assigned hostname stands
  CONNECT_VANITY_HOSTNAME: <Option>{
    name: 'connect_vanity_hostname',
    default: undefined,
  },
  // Where certificate issuance for the Cardinal-assigned hostname stands, as JSON:
  // { state, reason, retryAt, expiresAt }. The Remote Access Server narrates it over the control
  // channel, because that channel being up says nothing about whether a certificate ever arrived
  CONNECT_CERT_STATE: <Option>{
    name: 'connect_cert_state',
    default: undefined,
  },
  // Long-lived credential for the backup service, held separately from the
  // Remote Access one: a scheduled run has no signed-in user to borrow a token
  // from, and the two features are enabled and disabled independently
  BACKUP_SERVER_TOKEN: <Option>{
    name: 'backup_server_token',
    default: undefined,
  },
  // base64 of the unwrapped 32-byte data root key, written only for encrypted
  // backups. It protects the cloud copy; the files behind it are already in the
  // clear on this machine, so storing it here concedes nothing the disk has not
  BACKUP_DATA_ROOT_KEY: <Option>{
    name: 'backup_data_root_key',
    default: undefined,
  },
  // Long-lived credential for this server's cloud invitations, minted the first
  // time an invitation is created and held separately from the Remote Access and
  // backup credentials so each can be revoked without touching the others
  INVITATIONS_SERVER_TOKEN: <Option>{
    name: 'invitations_server_token',
    default: undefined,
  },
  // The cloud OAuth issuer's signing keys (JWKS) as last fetched, as JSON, so a
  // server that restarts with no internet still verifies the tokens apps redeem
  CLOUD_OAUTH_KEY_SET: <Option>{
    name: 'cloud_oauth_key_set',
    default: undefined,
  },
  // UPnP/NAT-PMP automatic port mapping. Opt-in via the Admin app; only works
  // with host networking
  PORT_MAPPING_ENABLED: <Option>{
    name: 'port_mapping_enabled',
    default: false,
  },
  // The port for the Remote Access HTTPS listener (also the port the
  // PortMapper maps). Unset means DEFAULT_MEDIA_SERVER_PORT
  CONNECT_HTTPS_PORT: <Option>{
    name: 'connect_https_port',
    default: undefined,
  },
  // Long-lived credential for Uptime, held apart from the other cloud
  // credentials so each service can be revoked without touching the others
  UPTIME_SERVER_TOKEN: <Option>{
    name: 'uptime_server_token',
    default: undefined,
  },
  // ISO timestamp of the last ping the intake server acknowledged
  UPTIME_LAST_ACK_AT: <Option>{
    name: 'uptime_last_ack_at',
    default: undefined,
  },
  // The last ping failure, as JSON: { at: ISO string, message: string }
  UPTIME_LAST_ERROR: <Option>{
    name: 'uptime_last_error',
    default: undefined,
  },
  // Long-lived credential for the Catalog API, minted with the `catalog` purpose
  CATALOG_SERVER_TOKEN: <Option>{
    name: 'catalog_server_token',
    default: undefined,
  },
  // Whether the owner turned online artwork on
  CATALOG_ENABLED: <Option>{
    name: 'catalog_enabled',
    default: false,
  },
  // The owner's personal provider keys, as JSON: { [providerId]: key }. Never returned by any endpoint.
  CATALOG_PROVIDER_KEYS: <Option>{
    name: 'catalog_provider_keys',
    default: undefined,
  },
}
