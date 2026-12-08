import * as request from 'supertest'

import { TestApp } from './create-app'
import { UserService } from '../../src/modules/user/user.service'

// Sets the server up and logs in as the guest account, returning its access token
export async function loginAsGuest(testApp: TestApp): Promise<string> {
  await request(testApp.app.getHttpServer())
    .post('/api/v1/setup')
    .send({ serverName: 'Test Server', theme: 'dark', sendAnonymousUsageData: false })

  const guestUser = await testApp.moduleRef.get(UserService).getGuestAccount()

  const loginRes = await request(testApp.app.getHttpServer())
    .post('/api/v1/auth/login')
    .set('cardinal-app', 'admin')
    .send({ userId: guestUser.userId })
    .expect(201)

  return loginRes.body.JWT
}
