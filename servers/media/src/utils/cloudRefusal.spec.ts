import { INSTANCE_MISMATCH, SIGN_IN_AGAIN_MESSAGE, cloudRefusalMessage, credentialKeptMessage } from './cloudRefusal'

describe('cloudRefusalMessage', () => {
  it("asks for a fresh sign-in when the cloud says the token was not this server's", () => {
    expect(cloudRefusalMessage({ code: INSTANCE_MISMATCH, message: 'This token was not issued for this server.' }, 'fallback'))
      .toBe(SIGN_IN_AGAIN_MESSAGE)
  })

  it("passes any other refusal's own message through", () => {
    expect(cloudRefusalMessage({ code: 'server_slots_exhausted', message: 'Every server slot is in use.' }, 'fallback'))
      .toBe('Every server slot is in use.')
  })

  it('falls back when the cloud said nothing usable', () => {
    expect(cloudRefusalMessage(null, 'fallback')).toBe('fallback')
    expect(cloudRefusalMessage({ message: '' }, 'fallback')).toBe('fallback')
    expect(cloudRefusalMessage({ message: { nested: true } }, 'fallback')).toBe('fallback')
  })
})

describe('credentialKeptMessage', () => {
  it('names the service and how to release its credential', () => {
    const message = credentialKeptMessage('Remote Access')

    expect(message).toContain('Remote Access')
    expect(message).toContain('Sign out and sign back in with Cardinal')
  })
})
