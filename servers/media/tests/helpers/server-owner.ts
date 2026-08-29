/**
 * Bootstraps the server owner for suites that must authenticate as one.
 *
 * The owner is made the way the product makes one: an unclaimed server meets a Cardinal account it
 * has never seen, which is SSO path 2 (see tests/integration/auth/sso-join.spec.ts). The account
 * that arrives first claims the server and becomes its owner.
 */

import * as request from 'supertest'

import { TestApp } from './create-app'
import { buildFakeCloudJWT, installCloudStub } from './cloud-stub'
import { CloudUserService } from '../../src/modules/user/cloud-user.service'
import { UserService } from '../../src/modules/user/user.service'

export const OWNER_CLOUD_ID = 'cloud-owner-1'

export type ServerOwner = {
  authToken: string,
  cloudJWT: string,
}

/**
 * A cloud account token shaped the way the local IDP reads one: `sub` is what the local user is
 * matched on, `userId` is what the cloud user object is keyed by.
 */
export function buildOwnerCloudJWT(cloudUserId: string = OWNER_CLOUD_ID): string {
  return buildFakeCloudJWT({
    sub: cloudUserId,
    userId: cloudUserId,
    role: 'active',
    sso: true,
    exp: Math.floor(Date.now() / 1000) + 3600,
    iat: Math.floor(Date.now() / 1000),
  })
}

/**
 * Claims a freshly set up test server and returns the owner's local access token alongside the
 * cloud token that claimed it, which cloud-linked accounts send as their second header.
 *
 * The cloud stub installed here is deliberately left in place: the claim this login triggers runs
 * after the response returns, so restoring fetch immediately would let it reach the real cloud.
 * The suite's own `installCloudStub` replaces it on the first `beforeEach`.
 */
export async function claimServerAsOwner(testApp: TestApp, cloudUserId: string = OWNER_CLOUD_ID): Promise<ServerOwner> {
  const cloudJWT = buildOwnerCloudJWT(cloudUserId)

  jest.spyOn(testApp.moduleRef.get(CloudUserService), 'getCardinalCloudUser')
    .mockImplementation(async () => ({
      userId: cloudUserId,
      role: 'active',
      confirmedEmail: true,
      subscription: 'pro',
    }))

  installCloudStub(() => ({ status: 201, body: { claimId: 'claim-1' } }))

  const loginRes = await request(testApp.app.getHttpServer())
    .post('/api/v1/auth/login')
    .set('cardinal-app', 'admin')
    .send({ cardinalJWT: cloudJWT })
    .expect(201)

  return { authToken: loginRes.body.JWT, cloudJWT }
}

/**
 * Logs into the Guest Account, which holds the administrator role.
 */
export async function loginAsGuest(testApp: TestApp): Promise<string> {
  const guestAccount = await testApp.moduleRef.get(UserService).getGuestAccount()

  const loginRes = await request(testApp.app.getHttpServer())
    .post('/api/v1/auth/login')
    .set('cardinal-app', 'admin')
    .send({ userId: guestAccount.userId })
    .expect(201)

  return loginRes.body.JWT
}
