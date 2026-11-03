import { Module } from '@nestjs/common'
import { JwtModule } from '@nestjs/jwt'
import { TypeOrmModule } from '@nestjs/typeorm'

import { CorsModule } from '../cors/cors.module'
import { DatabaseModule } from '../database/database.module'
import { InvitationModule } from '../invitation/invitation.module'
import { SettingsModule } from '../settings/settings.module'
import { UserModule } from '../user/user.module'

import { AuthService } from './auth.service'
import { LoginController } from './auth.controller'

import { getSigningSecret } from '../../utils/jwt'
import { TokenService } from './token.service'
import { CardinalSSOStrategy } from './strategies/cardinal-sso.service'
import { LocalAuthStrategy } from './strategies/local.service'
import { CloudTokenVerifier } from './oauth/cloud-token-verifier.service'
import { RedeemedCloudToken } from './oauth/redeemed-cloud-token.entity'
import { RedeemedCloudTokenService } from './oauth/redeemed-cloud-token.service'
import { SessionRefreshToken } from './oauth/session-refresh-token.entity'
import { SessionRefreshTokenService } from './oauth/session-refresh-token.service'
import { TokenExchangeService } from './oauth/token-exchange.service'
import { TokenController } from './oauth/token.controller'

@Module({
  imports: [
    JwtModule.register({
      secret: getSigningSecret(),
    }),
    TypeOrmModule.forFeature([SessionRefreshToken, RedeemedCloudToken]),
    CorsModule,
    DatabaseModule,
    InvitationModule,
    SettingsModule,
    UserModule,
  ],
  exports: [
    AuthService,
    TokenService,
    LocalAuthStrategy,
    CardinalSSOStrategy,
  ],
  providers: [
    AuthService,
    TokenService,
    LocalAuthStrategy,
    CardinalSSOStrategy,
    CloudTokenVerifier,
    RedeemedCloudTokenService,
    SessionRefreshTokenService,
    TokenExchangeService,
  ],
  controllers: [LoginController, TokenController],
})
export class AuthModule {}
