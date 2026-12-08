import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'

import { InvitationController } from './invitation.controller'
import { InvitationService } from './invitation.service'
import { CloudInvitationService } from './cloud-invitation.service'
import { InvitationsTokenRefresher } from './invitations-token-refresher'

import { Invitation } from './invitation.entity'

import { DatabaseModule } from '../database/database.module'
import { UserModule } from '../user/user.module'

/*
 * The Invitation entity is registered but no longer read or written: invitations
 * live in Cardinal's cloud. The table stays so that existing installs keep their
 * schema and the factory reset keeps something to clear.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([Invitation]),
    DatabaseModule,
    UserModule,
  ],
  exports: [
    TypeOrmModule,
    InvitationService,
    CloudInvitationService,
  ],
  providers: [
    InvitationService,
    CloudInvitationService,
    InvitationsTokenRefresher,
  ],
  controllers: [InvitationController],
})
export class InvitationModule {}
