import { MediaServerRoleNames, MediaServerRoles } from '@cardinalapps/access-control/dist/cjs'
import { IsOptional, IsString, IsNotEmpty, IsIn } from 'class-validator'

const ASSIGNABLE_ROLES = Object.values(MediaServerRoles)
  .filter((role) => role.assignable)
  .map((role) => role.name)

export class CreateUser {
  @IsOptional()
  @IsString()
  cardinalJWT?: string

  @IsOptional()
  @IsString()
  username?: string

  @IsOptional()
  @IsString()
  password?: string

  @IsString()
  @IsNotEmpty()
  @IsIn(ASSIGNABLE_ROLES)
  role: MediaServerRoleNames
}
