import type { AddressInfo } from 'node:net'
import type { Server } from 'node:http'

import { afterEach, beforeEach, describe, expect, test } from '@jest/globals'
import express from 'express'

import {
  bearerAuth,
  createVerifier,
  requireScopes,
  type AccessTokenVerifier,
  type BearerAuthOptions,
  type OAuthRequest,
} from '../src'
import { ISSUER, JWKS_URI, RESOURCE, startTestIssuer, type TestIssuer } from './helpers/issuer'

let issuer: TestIssuer
let verifier: AccessTokenVerifier
let server: Server | null = null

beforeEach(async () => {
  issuer = await startTestIssuer()
  verifier = createVerifier({ issuer: ISSUER, resource: RESOURCE, jwksUri: JWKS_URI, fetch: issuer.fetch })
})

afterEach(async () => {
  await new Promise<void>((resolve) => (server ? server.close(() => resolve()) : resolve()))
  server = null
})

async function serve(options: BearerAuthOptions = {}, ...extra: express.RequestHandler[]): Promise<string> {
  const app = express()
  app.get('/thing', bearerAuth(verifier, { realm: 'notes', ...options }), ...extra, (req, res) => {
    const { oauth } = req as unknown as OAuthRequest
    res.json({ sub: oauth.sub, scopes: oauth.scopes })
  })
  server = app.listen(0, '127.0.0.1')
  await new Promise<void>((resolve) => server!.once('listening', () => resolve()))
  return `http://127.0.0.1:${(server!.address() as AddressInfo).port}/thing`
}

async function call(url: string, authorization?: string) {
  const res = await fetch(url, { headers: authorization === undefined ? {} : { Authorization: authorization } })
  return { status: res.status, challenge: res.headers.get('www-authenticate'), retryAfter: res.headers.get('retry-after'), body: await res.json() }
}

describe('bearerAuth', () => {
  test('passes a valid token through with its principal on the request', async () => {
    const url = await serve()

    const res = await call(url, `Bearer ${await issuer.mint({ sub: 'pairwise-subject-0000007', scope: 'notes' })}`)

    expect(res.status).toBe(200)
    expect(res.body).toEqual({ sub: 'pairwise-subject-0000007', scopes: ['notes'] })
  })

  test('accepts the scheme in any case', async () => {
    const url = await serve()

    const res = await call(url, `bearer ${await issuer.mint()}`)

    expect(res.status).toBe(200)
  })

  test('answers a request without credentials with a bare challenge', async () => {
    const url = await serve()

    const res = await call(url)

    expect(res.status).toBe(401)
    expect(res.challenge).toBe('Bearer realm="notes"')
    expect(res.body.error).toBe('invalid_token')
  })

  test('ignores a token anywhere but the Authorization header', async () => {
    const url = await serve()

    const res = await call(`${url}?access_token=${await issuer.mint()}`)

    expect(res.status).toBe(401)
    expect(res.challenge).toBe('Bearer realm="notes"')
  })

  test('treats another scheme as no credentials', async () => {
    const url = await serve()

    const res = await call(url, 'Basic dXNlcjpwYXNz')

    expect(res.status).toBe(401)
    expect(res.challenge).toBe('Bearer realm="notes"')
  })

  test('answers a malformed Authorization header with invalid_request', async () => {
    const url = await serve()

    const res = await call(url, 'Bearer two tokens')

    expect(res.status).toBe(400)
    expect(res.challenge).toMatch(/^Bearer realm="notes", error="invalid_request"/)
    expect(res.body.error).toBe('invalid_request')
  })

  test('answers a refused token with invalid_token', async () => {
    const url = await serve()

    const res = await call(url, `Bearer ${await issuer.mint({ expiresInSec: -3600 })}`)

    expect(res.status).toBe(401)
    expect(res.challenge).toMatch(/^Bearer realm="notes", error="invalid_token", error_description="[^"]+"$/)
    expect(res.body.error).toBe('invalid_token')
  })

  test('answers a missing scope with insufficient_scope and names the scope', async () => {
    const url = await serve({ scopes: ['notes'] })

    const res = await call(url, `Bearer ${await issuer.mint({ scope: 'notes:read' })}`)

    expect(res.status).toBe(403)
    expect(res.challenge).toMatch(/^Bearer realm="notes", error="insufficient_scope", error_description="[^"]+", scope="notes"$/)
    expect(res.body.error).toBe('insufficient_scope')
  })

  test('accepts any one of anyScope, naming the first when none is held', async () => {
    const url = await serve({ anyScope: ['notes:read', 'notes'] })

    expect((await call(url, `Bearer ${await issuer.mint({ scope: 'notes' })}`)).status).toBe(200)
    const refused = await call(url, `Bearer ${await issuer.mint({ scope: 'openid' })}`)
    expect(refused.status).toBe(403)
    expect(refused.challenge).toMatch(/scope="notes:read"$/)
  })

  test('answers 503 without a challenge when the signing keys cannot be fetched', async () => {
    issuer.offline = true
    const url = await serve()

    const res = await call(url, `Bearer ${await issuer.mint()}`)

    expect(res.status).toBe(503)
    expect(res.challenge).toBeNull()
    expect(res.retryAfter).toBe('5')
    expect(res.body.error).toBe('temporarily_unavailable')
  })

  test('lets the service write its own refusal body', async () => {
    const url = await serve({
      onRefusal: (refusal, res) => {
        res.statusCode = refusal.status
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify({ error: refusal.status === 401 ? 'unauthorized' : refusal.error }))
      },
    })

    const res = await call(url)

    expect(res.status).toBe(401)
    expect(res.body).toEqual({ error: 'unauthorized' })
  })

  test('escapes quotes in the realm', async () => {
    const url = await serve({ realm: 'say "hi"' })

    const res = await call(url)

    expect(res.challenge).toBe('Bearer realm="say \\"hi\\""')
  })
})

describe('requireScopes', () => {
  test('checks scopes on a request bearerAuth already let through', async () => {
    const url = await serve({}, requireScopes(['notes']))

    expect((await call(url, `Bearer ${await issuer.mint({ scope: 'notes' })}`)).status).toBe(200)
    const refused = await call(url, `Bearer ${await issuer.mint({ scope: 'notes:read' })}`)
    expect(refused.status).toBe(403)
    expect(refused.challenge).toMatch(/error="insufficient_scope"/)
  })
})
