# OpenAPI Spec & Generated Client

Two generated artifacts are committed to this repo. They sit in a chain, but the
chain is deliberately broken in the middle:

```
servers/media source  →  servers/media/openapi.json  ⇢  servers/mcp/spec/openapi.json  →  servers/mcp/src/generated/mediaApi.ts
        (code)              (generate:openapi)            (vendored snapshot, sync:spec)          (generate:client)
```

The solid arrows are automatic and enforced. The dashed one is not: the MCP
server pins its own copy of the spec and only moves to a newer one when someone
decides to. That is what keeps Media Server work free of MCP obligations.

Treat every generated file like a lockfile: never edit one by hand, always
regenerate it in the same commit as the change that invalidates it.

## The spec: `servers/media/openapi.json`

The Media Server builds its OpenAPI spec from its Nest controllers and DTOs.
Regenerate it with:

```
pnpm --filter @cardinalapps/media-server generate:openapi
```

CI regenerates the spec from committed source and diffs it against the committed
file, so an endpoint change that ships without its regen fails validation.

## The typed client: `servers/mcp/src/generated/mediaApi.ts`

The MCP server does not track the Media Server's spec at HEAD. It vendors a
snapshot at `servers/mcp/spec/openapi.json` and generates its TypeScript client
from that, using
[openapi-typescript](https://www.npmjs.com/package/openapi-typescript):

```
pnpm --filter @cardinalapps/mcp-server generate:client
```

Staleness is enforced by a unit test in the package, which regenerates and
compares byte-for-byte against the committed client. That check is **purely
internal** — vendored spec against generated client. It never reads
`servers/media/openapi.json`, so it cannot be tripped by a change to the Media
Server.

The snapshot is a pinned API version, and the live server on the other end may
be older or newer than it. The generated types are a development aid, not a
runtime guarantee; tools should tolerate fields the real server does not send.

## Adding or changing a Media Server endpoint

**This requires nothing on the MCP side.** Write the controller and DTO changes,
run `generate:openapi`, and commit the updated spec with your change. You are
done. The MCP server keeps building and testing against its own snapshot, and no
MCP test can fail because of your change.

One thing worth doing for whoever syncs later: give every response a real DTO.
Endpoints that document only an `example` produce `unknown` types in the
generated client.

## Syncing the snapshot

Run this when the MCP effort wants API surface the snapshot does not have yet —
not on a schedule, and not because the Media Server changed:

```
pnpm --filter @cardinalapps/mcp-server sync:spec
```

It copies the Media Server's committed spec over the vendored one and
regenerates the client. Commit the updated `spec/openapi.json` and
`mediaApi.ts` together.

A sync is a version bump, so it can break things: if an endpoint an existing
tool uses changed shape, the regenerated types will fail the MCP server's
typecheck. Fix the affected tools in the same change rather than syncing and
leaving the breakage for someone else.

## New endpoints do not become MCP tools automatically

The MCP tool roster is curated by hand. Generated types describe what the
server *can* do; a tool is only added deliberately, with a hand-written name
and description (tool names are never derived from the spec's operationIds,
which contain duplicates). A new endpoint appearing in `mediaApi.ts` with no
tool referencing it is the normal state, not an oversight.
