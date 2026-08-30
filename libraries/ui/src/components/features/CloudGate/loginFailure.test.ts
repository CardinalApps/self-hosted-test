import { describe, it, expect } from 'vitest'

import { classifyLoginFailure } from './loginFailure'

describe('classifyLoginFailure', () => {
  it('sends the 403 the local IDP uses for every unlinked-account reason to the unlinked screen', () => {
    expect(classifyLoginFailure({
      status: 403,
      code: 'Forbidden',
      message: 'Error: Cannot log into a cloud account without a SSO JWT',
    })).toBe('unlinked')
  })

  it('does not send a cloud outage to the unlinked screen', () => {
    expect(classifyLoginFailure({
      status: 503,
      code: 'cloud_unavailable',
      message: 'The Cardinal cloud could not be reached.',
    })).toBe('connect-error')
  })

  it('falls back to the generic connection error when no status was preserved', () => {
    expect(classifyLoginFailure({ name: 'SyntaxError', message: 'Unexpected token' })).toBe('connect-error')
    expect(classifyLoginFailure(undefined)).toBe('connect-error')
  })
})
