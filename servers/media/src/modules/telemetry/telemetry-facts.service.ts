import * as os from 'os'
import { Injectable } from '@nestjs/common'
import { ModuleRef } from '@nestjs/core'
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm'
import { DataSource, Repository } from 'typeorm'

import { AppService } from '../app/app.service'
import { User } from '../user/user.entity'
import { Designations } from '../user/types'

import { isContainerEnv, isPackagedBinary } from '../../utils/env'
import { bucketCount } from './buckets'
import {
  CensusDimension,
  CensusDimensions,
  DatabaseKind,
  DeploymentKind,
  GuestAccountState,
  OSFamily,
} from './types'

const UNKNOWN_VERSION = 'unknown'

// Anything outside the set becomes `other`, so a niche platform cannot single an installation out
const OS_FAMILIES: Record<string, OSFamily> = {
  linux: OSFamily.LINUX,
  darwin: OSFamily.DARWIN,
  win32: OSFamily.WINDOWS,
}

type AuthMixRow = {
  local_only: string | number | null,
  cloud_linked: string | number | null,
  guest_present: string | number | null,
  guest_enabled: string | number | null,
}

/**
 * Collects what this installation *is*, as a set of enumerated dimensions.
 *
 * Nothing here is free-form and nothing identifies the installation: counts are
 * bucketed, the platform is folded into a family, and the durable instance ID
 * is deliberately absent.
 */
@Injectable()
export class TelemetryFactsService {
  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    /* AppService belongs to AppModule, which imports this module; resolving it
       lazily out of the container keeps the dependency one-directional. */
    private readonly moduleRef: ModuleRef,
  ) {}

  async collect(): Promise<CensusDimensions> {
    const authMix = await this.getAuthMix()

    return {
      [CensusDimension.MEDIA_SERVER_VERSION]: this.getVersion(),
      [CensusDimension.DATABASE]: this.dataSource.options.type === 'postgres'
        ? DatabaseKind.POSTGRES
        : DatabaseKind.SQLITE,
      [CensusDimension.DEPLOYMENT]: this.getDeployment(),
      [CensusDimension.OS_FAMILY]: OS_FAMILIES[os.platform()] ?? OSFamily.OTHER,
      ...authMix,
    }
  }

  private getVersion(): string {
    try {
      return this.moduleRef.get(AppService, { strict: false }).getMediaServerVersion() || UNKNOWN_VERSION
    } catch {
      return UNKNOWN_VERSION
    }
  }

  private getDeployment(): DeploymentKind {
    if (isContainerEnv()) return DeploymentKind.DOCKER
    if (isPackagedBinary()) return DeploymentKind.BINARY
    return DeploymentKind.SOURCE
  }

  /**
   * One aggregate pass over the user table for the composition snapshot: how
   * many accounts sign in locally, how many are linked to a Cardinal account,
   * and whether the guest account exists and is enabled.
   *
   * `SUM(CASE WHEN ...)` rather than `COUNT(...) FILTER (...)` because the
   * filter clause is not portable across both supported databases, and the
   * guest test spells out the NULL case because SQL's three-valued logic drops
   * rows with no designation from a plain `!=` comparison.
   */
  private async getAuthMix(): Promise<CensusDimensions> {
    const guestTest = 'user.designation = :guest'
    const notGuest = `(user.designation IS NULL OR NOT (${guestTest}))`

    const row: AuthMixRow = await this.userRepository
      .createQueryBuilder('user')
      .select(`SUM(CASE WHEN ${notGuest} AND user.cardinalId IS NULL THEN 1 ELSE 0 END)`, 'local_only')
      .addSelect(`SUM(CASE WHEN ${notGuest} AND user.cardinalId IS NOT NULL THEN 1 ELSE 0 END)`, 'cloud_linked')
      .addSelect(`SUM(CASE WHEN ${guestTest} THEN 1 ELSE 0 END)`, 'guest_present')
      .addSelect(`SUM(CASE WHEN ${guestTest} AND user.enabled THEN 1 ELSE 0 END)`, 'guest_enabled')
      .setParameters({ guest: Designations.GUEST_ACCOUNT })
      .getRawOne()

    return {
      [CensusDimension.LOCAL_ONLY_USERS]: bucketCount(toCount(row?.local_only)),
      [CensusDimension.CLOUD_LINKED_USERS]: bucketCount(toCount(row?.cloud_linked)),
      [CensusDimension.GUEST_ACCOUNT]: guestAccountState(row),
    }
  }
}

// Postgres returns a bigint SUM as a string, and both databases return null for an empty table
function toCount(value: string | number | null | undefined): number {
  const count = Number(value ?? 0)
  return Number.isFinite(count) ? count : 0
}

function guestAccountState(row: AuthMixRow | undefined): GuestAccountState {
  if (!toCount(row?.guest_present)) return GuestAccountState.ABSENT
  return toCount(row?.guest_enabled) ? GuestAccountState.ENABLED : GuestAccountState.DISABLED
}
