# @cardinalapps/oauth-resource

Lets a resource server accept Cardinal OAuth access tokens. Every Cardinal headless service uses it,
whether Cardinal hosts it (Notes) or a user does (Media Server).

Tokens are RFC 9068 JWT access tokens issued by the Cardinal auth server: `typ: at+jwt`, RS256, and a
`kid` from the issuer's JWKS. The contract is the auth server's OpenAPI spec
(`OAuthAccessTokenClaims`, `OAuthResource`, `OAuthScope` and its `x-scope-registry`).

## Verifying tokens

```ts
import { createVerifier } from '@cardinalapps/oauth-resource/dist/cjs'

const verifier = createVerifier({
  issuer: 'https://auth-api.cardinalapps.cloud',
  resource: 'https://notes-api.cardinalapps.cloud',
})

const principal = await verifier.verify(token) // throws AccessTokenError
```

`verify` accepts a token only when:

- `alg` is RS256 and `typ` is `at+jwt`. An ID token, an HS256 Cardinal session token, or `alg: none`
  is refused before any key is fetched.
- `iss` equals `issuer` exactly.
- `aud` contains `resource` exactly.
- `exp`, `nbf` and `iat` are within the clock skew (30 seconds by default).
- `sub`, `client_id` and `scope` are present.

An `AccessTokenError` has a `kind`:

- `invalid`: answer 401. The `code` says why (`expired`, `audience`, `algorithm`, ...).
- `unavailable`: the signing keys could not be fetched and none are cached, or the cached ones are
  past `jwksMaxStaleMs` (below). Answer 503, never 401, or every user is signed out whenever the
  issuer is unreachable.

`principal.sub` is pairwise for Cardinal-hosted resources: only `(clientId, sub)` names an account.
For a self-hosted Media Server it is the cloud account ID, which the server stores as `cardinalId`.

### Signing keys

Without `jwksUri`, the JWKS URI comes from the issuer's discovery document, which must name the
same issuer. The key set is cached for 10 minutes. After that it keeps serving while a refresh runs
in the background. A token with an unknown `kid` triggers a refetch, so key rotation needs no
restart. Every fetch after the first waits at least a minute after the previous attempt. This holds
whether the issuer is down or someone sends tokens with made-up `kid`s.

### Offline servers

A self-hosted server can lose its internet connection, and restart while offline. Give the verifier
a `keySetStore` and it saves every key set it fetches, with the time of the fetch, and loads the
stored one at startup. While the issuer is unreachable, it keeps verifying against the keys it last
saw. By default that holds however old they are.

```ts
const verifier = createVerifier({
  issuer,
  resource,
  keySetStore: {
    load: async () => JSON.parse((await settings.get('oauth_jwks')) ?? 'null'),
    save: async (keySet) => settings.set('oauth_jwks', JSON.stringify(keySet)),
  },
  onWarning: (message, err) => logger.warn({ err }, message),
})
```

A stored set is ignored when it was saved for another issuer or JWKS URI, or has no numeric
`fetchedAt`.

#### Maximum staleness

Keeping old keys forever has a cost: when the issuer withdraws a key (after a leak, say), a server
that cannot reach the JWKS never hears of it and keeps accepting tokens signed with it. Set
`jwksMaxStaleMs` to bound that:

```ts
const verifier = createVerifier({
  issuer,
  resource,
  keySetStore,
  jwksMaxStaleMs: 30 * 24 * 60 * 60 * 1000, // 30 days
})
```

The clock starts at the last successful fetch (`fetchedAt`, also for a stored set) and every
successful fetch restarts it. Once the keys are that old, a verification waits for a fetch instead
of serving them while one runs in the background. If the fetch fails, it throws `unavailable` (503),
as with no keys at all, until a fetch succeeds. Fetches still wait out the refetch cooldown, so an
unreachable issuer is not asked on every request. Unset, there is no limit.

## Scopes

`parseScope`, `hasScopes`, `hasAnyScope`, `scopeFamily`, `scopeFamilies`, `lookupScope` and
`isGrantableScope` follow the registry in the spec. The only implication is the one the registry
states: `notes` includes `notes:read`. Identity scopes (`openid`, `profile`, `email`,
`offline_access`) belong to the `identity` family. The family of any other scope is its prefix.

## Express

```ts
import { bearerAuth, requireScopes, type OAuthRequest } from '@cardinalapps/oauth-resource/dist/cjs'

app.get('/v1/notes', bearerAuth(verifier, { realm: 'notes', anyScope: ['notes:read', 'notes'] }), handler)
```

The token is read from the `Authorization` header only, never from the query or the body. A
refusal follows RFC 6750:

| Case | Status | `WWW-Authenticate` |
|---|---|---|
| No bearer credentials | 401 | `Bearer realm="…"`, with no error code |
| Malformed header | 400 | `error="invalid_request"` |
| Refused token | 401 | `error="invalid_token"` |
| Missing scope | 403 | `error="insufficient_scope", scope="…"` |
| Keys unavailable | 503 | none, with `Retry-After: 5` |

The body is `{ error, error_description }`. Pass `onRefusal` to write your own body.

On success the principal is on `req.oauth`. `requireScopes` and `requireAnyScope` check scopes on a
route behind a `bearerAuth` that several routes share.

## Nest

`createBearerGuard(verifier, options)` returns an object that fits `CanActivate`. It throws an
`OAuthRefusalError` instead of returning false, because Nest answers a false guard with a generic
403. Register a filter that writes the refusal:

```ts
@Catch(OAuthRefusalError)
export class OAuthRefusalFilter implements ExceptionFilter {
  catch(err: OAuthRefusalError, host: ArgumentsHost) {
    writeRefusal(err.refusal, host.switchToHttp().getResponse())
  }
}
```

## Account lookup (Cardinal-hosted services only)

`createInternalAccountsClient` calls the auth server's Managed Identity endpoints:

- `POST /oauth/internal/accounts/resolve` turns a token's `(client_id, sub)` into the cloud account,
  its state and its `entitlements` map.
- `GET /oauth/internal/accounts/{userId}/status` returns the same, starting from a cloud account ID.

You supply the Managed Identity token through `getAccessToken`, so the library has no Azure
dependency. Cache answers for 5 minutes, as the spec asks.

A self-hosted server never calls these endpoints. Its tokens already carry the cloud account ID, and
it has no Managed Identity.

## Consuming the package

`jose` 6 is published as ES modules only. The CommonJS build loads it with `require`, which needs
Node 20.19 or later, or 22.12 or later. Jest cannot load it without a transform, so a consumer's
Jest config needs:

```js
transformIgnorePatterns: ['/node_modules/(?!jose/)'],
```

## Scripts

- `pnpm build`: compile to `dist/cjs/`.
- `pnpm typecheck`: type-check the source and the tests.
- `pnpm test:unit`: Jest.
- `pnpm lint`: ESLint.
