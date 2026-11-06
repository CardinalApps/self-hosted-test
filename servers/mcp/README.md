# Cardinal MCP Server

A [Model Context Protocol](https://modelcontextprotocol.io) server that lets an MCP client
talk to a Cardinal Media Server. It speaks MCP over stdio and calls the Media Server's REST
API on the other side.

The MCP client starts this process; it is not part of the `pnpm dev` stack and it listens on
no port of its own.

## Configuration

Both settings are required, and either form may be used. A CLI flag wins over the
environment variable.

| Environment variable | CLI flag | Description |
| --- | --- | --- |
| `CARDINAL_MCP_URL` | `--url` | Base URL of the Media Server, e.g. `http://localhost:3080`. |
| `CARDINAL_MCP_TOKEN` | `--token` | A personal access token, starting with `cardinal_pat_`. |

Issue a personal access token from the Admin app: open Users, select the user, and use the Personal
Access Tokens section of their drawer. The server sends
it in the `Authorization` header and makes no other kind of request, so everything it can do
is bounded by the roles held by the user the token belongs to.

Missing or malformed configuration is reported on stderr and the process exits before
connecting.

## Running

```
pnpm build
pnpm start
```

For an MCP client, point the command at `index.js`:

```json
{
  "mcpServers": {
    "cardinal": {
      "command": "node",
      "args": ["/path/to/servers/mcp/index.js"],
      "env": {
        "CARDINAL_MCP_URL": "http://localhost:3080",
        "CARDINAL_MCP_TOKEN": "cardinal_pat_..."
      }
    }
  }
}
```

`pnpm dev` runs the same thing from source with `tsx`, reading `.env` if present.

Note that stdout carries the JSON-RPC stream. Anything this process needs to say goes to
stderr instead.

## Tools

| Tool | What it does |
| --- | --- |
| `whoami` | Identity and roles of the user the token belongs to (`GET /users/current`). |
| `get_server_status` | Health, instance, versions, available updates, and release channel. Most of these need no authentication, so it also answers when the token is bad — it says so and returns what it could read. |
| `create_playback_queue` | Create a static or dynamic playback queue for the token's user. |
| `list_playback_queues` | Page through the queues on the server, newest first. |
| `get_playback_queue` | One queue, optionally with the first page of its tracks in play order. |
| `extend_playback_queue` | Ask a dynamic queue's generator for more batches of tracks. |
| `set_rating` | Rate a track from 0 to 1. Exactly 1 is what the apps call a favorite. |
| `remove_rating` | Leave a track unrated, which is not the same as rating it zero. |

The write tools describe what they change and what they do not undo, because a model has no
other way to tell a reversible call from a permanent one. Queues and ratings belong to the
user the token belongs to and show up on every device that user is signed in on.

A queue carries its owning user, and that user record carries a password hash, so the queue
tools return a summary rather than the server's response as it stands.

Tool names are chosen for the model. They are deliberately not derived from the OpenAPI
`operationId`s, which are not unique across the Media Server API.

## Generated types

`spec/openapi.json` is this package's own vendored snapshot of the Media Server's OpenAPI
document, and `src/generated/mediaApi.ts` is generated from it. Both are committed, and
generation never reads the Media Server's spec directly.

```
pnpm generate:client   # regenerate the client from the vendored snapshot
pnpm sync:spec         # take a newer snapshot, then regenerate
```

A unit test regenerates and compares the two committed files, so an edited-by-hand client
fails the build. The comparison is internal: a change to the Media Server's API cannot
break this package on its own. Moving to a newer API version is a deliberate act — run
`sync:spec` when a tool needs surface the snapshot does not have yet, and fix whatever it
breaks in the same change.

## Version skew

The generated types describe the API version in `spec/openapi.json`, which is not
necessarily the version of the server on the other end. A user's server may be older or
newer than the snapshot. Tools should read the fields they need and tolerate their absence
rather than assume the live server matches the snapshot exactly; the types are a
development aid, not a runtime guarantee.

## Testing

```
pnpm test:unit          # config, error mapping, HTTP client, tool handlers, codegen drift
pnpm test:integration   # a real MCP client driving this server over stdio
```

The integration suite builds the package and runs it against a local HTTP stand-in for a
Media Server, including the rejected-token path.
