# Topology

This library provides infrastructure topology helpers and `fetch` functions for
Cardinal apps to use. This is intended to be used by both backend and frontend
Cardinal apps.

## Authorization

This package has no concept of authentication or authorization. It doesn't know
how to retrieve auth tokens from whatever environment it's running in. The apps
that use this package must extend the exported `fetch` functions by adding the
necessary auth headers. The one thing it can carry is the cloud user's token,
through the bearer token provider an app registers with
`registerBearerTokenProvider()`.

## Media Servers

`mediaServerAPI` is `fetch` for anything bound for a Cardinal Media Server,
whichever way the app reaches it: the server that serves the app, a direct
Remote Access hostname, or the relay. It attaches the cloud user's token under
`CardinalTolkien`, the one header both the Media Server and the relay read it
from. The Media Server's own `Authorization` header stays the app's job.

The relay admits a request on the cloud token in `CardinalTolkien` and forwards
`Authorization` to the Media Server untouched. A bare
`Authorization: Bearer <cloud token>` is also accepted, for callers with no
Media Server session of their own, and is stripped before forwarding. Nothing
gets through the relay without a cloud token, which is why client code must
never dial a Media Server with the global `fetch`: the shared ESLint config for
client packages (`@cardinalapps/eslint-config/client`) rejects it.
