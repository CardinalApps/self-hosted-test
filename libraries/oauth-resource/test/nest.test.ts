import { beforeEach, describe, expect, test } from '@jest/globals'

import { createBearerGuard, createVerifier, OAuthRefusalError, writeRefusal, type AccessTokenVerifier } from '../src'
import { ISSUER, JWKS_URI, RESOURCE, startTestIssuer, type TestIssuer } from './helpers/issuer'

let issuer: TestIssuer
let verifier: AccessTokenVerifier

beforeEach(async () => {
  issuer = await startTestIssuer()
  verifier = createVerifier({ issuer: ISSUER, resource: RESOURCE, jwksUri: JWKS_URI, fetch: issuer.fetch })
})

function contextFor(authorization?: string) {
  const request: { headers: Record<string, string>; oauth?: unknown } = {
    headers: authorization === undefined ? {} : { authorization },
  }
  return { request, context: { switchToHttp: () => ({ getRequest: () => request }) } }
}

describe('createBearerGuard', () => {
  test('lets a valid token through and puts its principal on the request', async () => {
    const guard = createBearerGuard(verifier, { scopes: ['notes'] })
    const { request, context } = contextFor(`Bearer ${await issuer.mint({ scope: 'notes' })}`)

    await expect(guard.canActivate(context)).resolves.toBe(true)
    expect(request.oauth).toEqual(expect.objectContaining({ scopes: ['notes'] }))
  })

  test('throws a refusal that carries the RFC 6750 response', async () => {
    const guard = createBearerGuard(verifier, { realm: 'notes', scopes: ['notes'] })
    const { context } = contextFor(`Bearer ${await issuer.mint({ scope: 'notes:read' })}`)

    const err = await guard.canActivate(context).catch((e: unknown) => e)

    expect(err).toBeInstanceOf(OAuthRefusalError)
    const { refusal } = err as OAuthRefusalError
    expect(refusal.status).toBe(403)
    expect(refusal.error).toBe('insufficient_scope')
    expect(refusal.headers['WWW-Authenticate']).toMatch(/^Bearer realm="notes", error="insufficient_scope"/)
  })
})

describe('writeRefusal', () => {
  test('writes the status, headers and body to a Node response', async () => {
    const guard = createBearerGuard(verifier)
    const err = (await guard.canActivate(contextFor().context).catch((e: unknown) => e)) as OAuthRefusalError
    const written: { status?: number; headers: Record<string, string>; body?: string } = { headers: {} }
    const res = {
      set statusCode(value: number) {
        written.status = value
      },
      setHeader: (name: string, value: string) => {
        written.headers[name] = value
      },
      end: (body: string) => {
        written.body = body
      },
    }

    writeRefusal(err.refusal, res)

    expect(written.status).toBe(401)
    expect(written.headers['WWW-Authenticate']).toBe('Bearer')
    expect(JSON.parse(written.body!)).toEqual({ error: 'invalid_token', error_description: expect.any(String) })
  })
})
