import { ExecutionContext, ForbiddenException } from '@nestjs/common'
import { Reflector } from '@nestjs/core'

import { AppController } from './app.controller'
import { CapabilitiesGuard } from '../../guards/capabilities.guard'

const contextFor = (handler: (...args: unknown[]) => unknown, roles?: { role: string }[]): ExecutionContext => ({
  getHandler: () => handler,
  switchToHttp: () => ({ getRequest: () => ({ user: roles ? { roles } : undefined }) }),
} as unknown as ExecutionContext)

describe.each([
  ['GET /ls', AppController.prototype.ls],
  ['GET /ls/roots', AppController.prototype.lsRoots],
])('%s capability gate', (_, handler) => {
  const guard = new CapabilitiesGuard(new Reflector())

  it.each(['owner', 'administrator'])('admits the %s role', (role) => {
    expect(guard.canActivate(contextFor(handler, [{ role }]))).toBe(true)
  })

  it.each(['media_apps_user', 'music_user', 'photos_user', 'cinema_user', 'newcomer'])('refuses the %s role', (role) => {
    expect(guard.canActivate(contextFor(handler, [{ role }]))).toBe(false)
  })

  it('refuses a request without roles', () => {
    expect(() => guard.canActivate(contextFor(handler))).toThrow(ForbiddenException)
  })
})
