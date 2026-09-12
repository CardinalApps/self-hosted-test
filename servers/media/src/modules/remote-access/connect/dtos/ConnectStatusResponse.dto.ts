import { ApiProperty } from '@nestjs/swagger'

export class ConnectHttpsStatus {
  @ApiProperty({ enum: ['stopped', 'running', 'error'], description: 'State of the Remote Access HTTPS listener, which serves direct connections.' })
  state: string

  @ApiProperty({ nullable: true, description: 'The port the listener is bound to, once running.' })
  port: number | null

  @ApiProperty({ nullable: true, description: 'Expiry of the TLS certificate in use, ISO 8601.' })
  certExpiresAt: string | null

  @ApiProperty({ nullable: true, description: 'Why the listener could not start or why cert material was rejected.' })
  lastError: string | null
}

export class ConnectCertificateStatus {
  @ApiProperty({
    enum: ['none', 'pending', 'live', 'failed'],
    description: 'Where certificate issuance for the assigned hostname stands. `none` means Remote Access is disabled or this server has not registered yet, `pending` means an issuance order is expected or under way, `live` means a certificate is in hand, and `failed` means the last attempt was refused or errored. Issuance is a separate asynchronous stage from the control channel, so a `connected` state says nothing about it.',
  })
  state: string

  @ApiProperty({ nullable: true, description: 'Why the last issuance attempt failed, as reported by the Remote Access Server. Null unless `state` is `failed`.' })
  reason: string | null

  @ApiProperty({ nullable: true, description: 'When issuance will be attempted again, ISO 8601. Null unless `state` is `failed`, and null there too when nothing can be promised.' })
  retryAt: string | null

  @ApiProperty({ nullable: true, description: 'Expiry of the certificate in hand, ISO 8601. Null unless `state` is `live`.' })
  expiresAt: string | null
}

export class ConnectStatusResponse {
  @ApiProperty({ description: 'Whether Remote Access is enabled on this server.' })
  enabled: boolean

  @ApiProperty({
    enum: ['disconnected', 'connecting', 'connected', 'auth_failed', 'not_approved', 'suspended'],
    description: 'Live state of the control channel to the Remote Access Server. `not_approved` means the cloud account is waiting on service access for a Remote Access feature, and `suspended` means the account is suspended; both retry on their own.',
  })
  state: string

  @ApiProperty({ nullable: true, description: 'The hostname assigned by the Remote Access Server, once registered.' })
  hostname: string | null

  @ApiProperty({ nullable: true, description: 'The owner-chosen vanity hostname, once the certificate covers it. Preferred over `hostname` when set.' })
  vanityHostname: string | null

  @ApiProperty({ nullable: true, description: 'Truncated SHA-256 fingerprint of the probe signing key, for support diagnostics.' })
  signingKeyFingerprint: string | null

  @ApiProperty({ nullable: true, description: 'Expiry of the stored cloud credential, ISO 8601.' })
  tokenExpiresAt: string | null

  @ApiProperty({ nullable: true, description: 'The externally reachable port advertised to the Remote Access Server.' })
  publicPort: number | null

  @ApiProperty({ nullable: true, description: 'The URL clients use to reach this server directly. Null until a hostname is assigned.' })
  directUrl: string | null

  @ApiProperty({ nullable: true, description: 'The URL clients use to reach this server through the relay.' })
  relayUrl: string | null

  @ApiProperty({ type: ConnectHttpsStatus, description: 'State of the listener that answers direct connections.' })
  https: ConnectHttpsStatus

  @ApiProperty({ type: ConnectCertificateStatus, description: 'Where certificate issuance stands. A `directUrl` is only reachable once this is `live`.' })
  certificate: ConnectCertificateStatus
}
