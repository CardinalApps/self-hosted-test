import { IsIn, IsISO8601, IsOptional, IsString } from 'class-validator'
import { MediaServerRoles } from '@cardinalapps/access-control/dist/cjs'

/**
 * Roles an invitation can grant. Owner is excluded by its own flag rather than
 * by name, so a future unassignable role is excluded for free.
 */
export const INVITABLE_ROLES = Object.values(MediaServerRoles)
  .filter((role) => role.assignable)
  .map((role) => role.name as string)

export class CreateInvitationDto {
  @IsString()
  @IsIn(INVITABLE_ROLES)
  role: string

  @IsISO8601()
  @IsOptional()
  expiresAt?: string

  /* Makes this a direct invitation for that one account. Normalizing and validating the identifier
     is the cloud's job — this server only carries it. */
  @IsString()
  @IsOptional()
  targetPublicUserId?: string
}
