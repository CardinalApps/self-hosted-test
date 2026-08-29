/**
 * GENERATED FILE — DO NOT EDIT BY HAND.
 *
 * Source: servers/mcp/spec/openapi.json (this package's vendored snapshot)
 * Regenerate: pnpm --filter @cardinalapps/mcp-server generate:client
 * Take a newer snapshot: pnpm --filter @cardinalapps/mcp-server sync:spec
 */

/* eslint-disable */

export interface paths {
    "/api": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get information about your API.
         * @description <h3>🛡️ Requires Capabilities: None</h3>
         */
        get: operations["AppController_apiHome"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/health": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Know if your Media Server is online.
         * @description <h3>🛡️ Requires Capabilities: None</h3>
         */
        get: operations["AppController_getHealth"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/release-channels": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get the current release channel.
         * @description <h3>🛡️ Requires Capabilities: None</h3>
         */
        get: operations["AppController_getCurrentReleaseChannel"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/updates": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Manually check for available updates.
         * @description <h3>🛡️ Requires Capabilities: None</h3>
         */
        get: operations["AppController_getAvailableUpdates"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/setup": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Initial setup.
         * @description <h3>🛡️ Requires Capabilities: None</h3>
         */
        post: operations["AppController_setup"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/instance": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get information about this server instance.
         * @description <h3>🛡️ Requires Capabilities: None</h3>
         */
        get: operations["AppController_getInstance"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/versions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get versions of things.
         * @description <h3>🛡️ Requires Capabilities: None</h3>
         */
        get: operations["AppController_getAppVersions"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/reset": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * 🛡️ Reset server state.
         * @description Deindexing media requires the `Indexing.Deindex` capability; a factory reset requires `MediaServer.FactoryReset`. Both types are gated behind a validation phrase that the user must type out: `Deindex media` and `Factory reset` respectively.<br /><hr /><h3>🛡️ Requires one of these Capabilities: <code>Indexing.Deindex</code> <code>MediaServer.FactoryReset</code></h3>
         */
        post: operations["AppController_reset"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/ls": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * List the contents of a directory.
         * @description <h3>🛡️ Requires Capabilities: None</h3>
         */
        get: operations["AppController_ls"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/dev/settings/{app}/{key}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Dev-only: read a settings value for the given app.
         * @description <h3>🛡️ Requires Capabilities: None</h3>
         */
        get: operations["DevController_getSetting"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/dev/last-claim-attempt": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Dev-only: read the in-memory record of the most recent claim attempt.
         * @description <h3>🛡️ Requires Capabilities: None</h3>
         */
        get: operations["DevController_lastClaimAttempt"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/dev/factory-reset": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Dev-only: factory-reset the server without the validation phrase.
         * @description <h3>🛡️ Requires Capabilities: None</h3>
         */
        post: operations["DevController_factoryReset"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/dev/options/{name}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Dev-only: read a server option by name.
         * @description <h3>🛡️ Requires Capabilities: None</h3>
         */
        get: operations["DevController_readOption"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/dev/first-time-setup": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Dev-only: complete first-time-setup without driving the wizard.
         * @description <h3>🛡️ Requires Capabilities: None</h3>
         */
        post: operations["DevController_firstTimeSetup"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/dev/users/local": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Dev-only: create a local user with the given role.
         * @description <h3>🛡️ Requires Capabilities: None</h3>
         */
        post: operations["DevController_createLocalUser"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/dev/users/{userId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /**
         * Dev-only: delete a user by userId.
         * @description <h3>🛡️ Requires Capabilities: None</h3>
         */
        delete: operations["DevController_deleteLocalUser"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/dev/users/grant-role": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Dev-only: grant a role to a user.
         * @description <h3>🛡️ Requires Capabilities: None</h3>
         */
        post: operations["DevController_grantRole"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/dev/users/revoke-role": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Dev-only: revoke a role from a user.
         * @description <h3>🛡️ Requires Capabilities: None</h3>
         */
        post: operations["DevController_revokeRole"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/dev/libraries": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Dev-only: insert a library row directly.
         * @description <h3>🛡️ Requires Capabilities: None</h3>
         */
        post: operations["DevController_createLibrary"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/dev/libraries/{libraryId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /**
         * Dev-only: delete a library by libraryId.
         * @description <h3>🛡️ Requires Capabilities: None</h3>
         */
        delete: operations["DevController_deleteLibrary"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/auth/login": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * 🛡️ Log into a Cardinal app.
         * @description Logs the user into a client application that is hosted (bundled web app) or served by this server.
         *
         *     If logging into the Guest Account, no credentials are required. If logging into a Cardinal Account, a valid Cardinal SSO token is required.
         *
         *     The client app <strong>must</strong> set the <code>cardinal-app</code> header for this request.
         *
         *     Only the capability corresponding to the application that you are trying to log into will be validated.<br /><hr /><h3>🛡️ Requires one of these Capabilities: <code>AdminApp.Login</code> <code>MusicApp.Login</code> <code>PhotosApp.Login</code> <code>CinemaApp.Login</code></h3>
         */
        post: operations["LoginController_login"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/auth/refresh": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Refresh access token using the httpOnly cookie.
         * @description <h3>🛡️ Requires Capabilities: None</h3>
         */
        post: operations["LoginController_refresh"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/auth/logout": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Clear the refresh token cookie.
         * @description <h3>🛡️ Requires Capabilities: None</h3>
         */
        post: operations["LoginController_logout"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/settings/{app}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get app settings.
         * @description <h3>🛡️ Requires Capabilities: None</h3>
         */
        get: operations["SettingsController_getAppSettings"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/settings": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /**
         * 🛡️ Save app settings.
         * @description When saving app settings, set the `app` for which this update applies. Explicitly set the app to `null` to apply the update to all apps. Account-scoped settings ignore `app` entirely and are always saved against the caller; settings that belong to the whole install require the `ServerSettings.Update` capability.<br /><hr /><h3>🛡️ Requires one of these Capabilities: <code>ServerSettings.Update</code></h3>
         */
        patch: operations["SettingsController_upsertSettings"];
        trace?: never;
    };
    "/api/v1/events/subscribe": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Subscribe to real time events.
         * @description Subscribe to events. An `EventSource` can be used to listen to events (the
         *     Swagger test page won't work).
         *
         *     Each client connection is unique to that client app, and clients will only
         *     receive the events that are meant for them.
         *
         *     Authenticate with the standard `Authorization` header. Clients built on the
         *     native browser `EventSource` cannot send headers; those can send the JWT in
         *     the deprecated `authorization` query param instead.<br /><hr /><h3>🛡️ Requires Capabilities: None</h3>
         */
        get: operations["EventController_sse"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/users/public": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get a list of users for the login screen.
         * @description <h3>🛡️ Requires Capabilities: None</h3>
         */
        get: operations["PublicUserController_getPublicUsers"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/users/current": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ Get the currently logged in user.
         * @description <h3>🛡️ Requires Capabilities: <code>CurrentUser.Read</code></h3>
         */
        get: operations["UserController_getCurrentUser"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /**
         * 🛡️ Update your own user.
         * @description <h3>🛡️ Requires Capabilities: <code>CurrentUser.Update</code></h3>
         */
        patch: operations["UserController_updateCurrentUser"];
        trace?: never;
    };
    "/api/v1/users/owner": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ Returns the server owner, if there is one.
         * @description <h3>🛡️ Requires Capabilities: <code>Users.Read</code></h3>
         */
        get: operations["UserController_getOwner"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/users/active": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ Get active Media Server users.
         * @description <h3>🛡️ Requires Capabilities: <code>Users.Read</code></h3>
         */
        get: operations["UserController_getActiveUsers"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/users": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ Get all users in this server.
         * @description <h3>🛡️ Requires Capabilities: <code>Users.Read</code></h3>
         */
        get: operations["UserController_getUsers"];
        put?: never;
        /**
         * 🛡️ Create a new local Media Server user.
         * @description <h3>🛡️ Requires Capabilities: <code>Users.Create</code></h3>
         */
        post: operations["UserController_createLocalUser"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/users/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ Get a specific user.
         * @description <h3>🛡️ Requires Capabilities: <code>Users.Read</code></h3>
         */
        get: operations["UserController_getUser"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /**
         * 🛡️ Update a user.
         * @description <h3>🛡️ Requires Capabilities: <code>Users.Update</code></h3>
         */
        patch: operations["UserController_updateUser"];
        trace?: never;
    };
    "/api/v1/licensing/subscription": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ Get the subscription tier.
         * @description <h3>🛡️ Requires Capabilities: <code>Users.Read</code></h3>
         */
        get: operations["LicensingController_getCurrentSubscription"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/licensing/seats": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ Get information about seat usage.
         * @description <h3>🛡️ Requires Capabilities: <code>Users.Read</code></h3>
         */
        get: operations["LicensingController_getSeats"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/roles/assignments": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ Get role assignments.
         * @description Get all role assignments for all users, or all role assignments for just one user.<br /><hr /><h3>🛡️ Requires Capabilities: <code>RoleAssignments.Read</code></h3>
         */
        get: operations["RBACController_getRoleAssignments"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/roles/{role}/assignments": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * 🛡️ Assign roles.
         * @description Assign a role to one or more users by creating role assignments. If the user already has the role, the existing assignment will be returned.<br /><hr /><h3>🛡️ Requires Capabilities: <code>RoleAssignments.Create</code></h3>
         */
        post: operations["RBACController_assignRoles"];
        /**
         * 🛡️ Revoke roles.
         * @description Revoke a role from one or more users by deleting role assignments. If the user does not have the role, nothing will happen. The Guest Account is protected from having its roles removed.<br /><hr /><h3>🛡️ Requires Capabilities: <code>RoleAssignments.Delete</code></h3>
         */
        delete: operations["RBACController_revokeRoles"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/index/state": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ Get the current state of the indexing service.
         * @description Returns a snapshot of the indexing state at
         *     this current moment. Use this endpoint for one-time checks.
         *     For real-time updates, use the `/events/subscribe` endpoint
         *     instead.
         *     <!-- Leave this line empty -->
         *     <br /><hr /><h3>🛡️ Requires Capabilities: <code>Indexing.Read</code></h3>
         */
        get: operations["IndexingController_getState"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /**
         * 🛡️ Control the current indexing run.
         * @description Update the state of the currently running indexing operation. This endpoint
         *     is dedicated to controlling the indexing service from the frontend, and
         *     cannot update completed runs.
         *
         *     This endpoint is designed to accept actions. Instead of sending the desired
         *     state, send an action and let the indexing service handle the change
         *     internally. So, you send "stop", and internally the service will terminate
         *     the run and change the state to `idle`.
         *
         *     Accepted actions are:
         *
         *     - `pause` - Pauses the run after the current file has completed indexing.
         *     The internal state will change to `paused`.
         *     - `resume` - Resumes a run and continues with the next file. Triggering
         *     resume on a run that isn't paused will have no effect. The internal
         *     state will change to `indexing`.
         *     - `stop` - Stops a run after the current file has completed indexing. The
         *     internal state will change to `idle`, and a new run can be started.
         *     <!-- Leave this line empty -->
         *     <br /><hr /><h3>🛡️ Requires Capabilities: <code>Indexing.Operate</code></h3>
         */
        patch: operations["IndexingController_changeState"];
        trace?: never;
    };
    "/api/v1/index/directories": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ Get your media directories.
         * @description Returns an array of all media directories that the user told Cardinal Media Server to use.<br /><hr /><h3>🛡️ Requires Capabilities: <code>Indexing.Read</code></h3>
         */
        get: operations["IndexingController_getDirectories"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/index/counts": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ Count your files.
         * @description <h3>🛡️ Requires Capabilities: <code>Indexing.Read</code></h3>
         */
        get: operations["IndexingController_getFileCounts"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/index/run/logs": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ Get logs for an indexing run.
         * @description <h3>🛡️ Requires Capabilities: <code>Indexing.Read</code></h3>
         */
        get: operations["IndexingController_getRunLogs"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/index/runs": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ Get your previous indexing runs.
         * @description <h3>🛡️ Requires Capabilities: <code>Indexing.Read</code></h3>
         */
        get: operations["IndexingController_getRuns"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/index/run": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * 🛡️ Start an indexing run.
         * @description Creates a new Run in the database and starts the indexing operation for
         *     that Run. This endpoint can only be used if there is not currently a run
         *     running.
         *
         *     The indexing operation will continue to run on the server after this
         *     endpoint has returned a response.
         *     <!-- Leave this line empty -->
         *     <br /><hr /><h3>🛡️ Requires Capabilities: <code>Indexing.Operate</code></h3>
         */
        post: operations["IndexingController_startManualIndexingRun"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/index/file": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ Get files from your index.
         * @description Get one or more files from your index. Depending on the filetype, addtional
         *     information will be returned about the entities that were extracted from
         *     the file.
         *     <!-- Leave this line empty -->
         *     <br /><hr /><h3>🛡️ Requires Capabilities: <code>Indexing.Operate</code></h3>
         */
        get: operations["IndexingController_getFile"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/index/files": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /**
         * 🛡️ Deindex one or more of your files.
         * @description Deindexes one or more files. To "deindex" means to delete the file entity
         *     and all of its derived entities like songs and episodes, and all of their
         *     derived entities like metadata and thumbnails.
         *
         *     Deindexing however does not delete cached static resources on the disk like
         *     the thumbnail files that the server generates when initially indexing
         *     things. Those now stale assets will eventually be deleted by a cleanup cron
         *     job.
         *
         *     If a wildcard (`*`) is given as the sole item in the array, all files will
         *     be deindexed. The wildcard method only supports hard deleting, so you must
         *     also set `hardDelete` to true to activate it. Only a `true` boolean will be
         *     returned when the wildcard operation is done.
         *
         *     By default, this deindexing is a soft delete. To perform a hard delete, set
         *     the `hardDelete` param to true.
         *     <!-- Leave this line empty -->
         *     <br /><hr /><h3>🛡️ Requires Capabilities: <code>Indexing.Deindex</code></h3>
         */
        delete: operations["IndexingController_deleteFiles"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/index/seed/large": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * 🛡️ Seed the index with millions of mock music files.
         * @description <h3>🛡️ Requires Capabilities: <code>Indexing.Operate</code></h3>
         */
        post: operations["IndexingController_seedIndexLarge"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/index/seed/fs": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * 🛡️ Seed the file system with mock music folders and files.
         * @description <h3>🛡️ Requires Capabilities: <code>Indexing.Operate</code></h3>
         */
        post: operations["IndexingController_seedIndexFs"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/index/seed/demo": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * 🛡️ Seed the curated public demo dataset (kiosk mode only).
         * @description <h3>🛡️ Requires Capabilities: <code>Indexing.Operate</code></h3>
         */
        post: operations["IndexingController_seedIndexDemo"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/music/track/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ Get a single music track.
         * @description <h3>🛡️ Requires Capabilities: <code>MusicTracks.Read</code></h3>
         */
        get: operations["MusicTrackController_getMusicTrack"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/music/tracks": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ Query music tracks.
         * @description <h3>🛡️ Requires Capabilities: <code>MusicTracks.Read</code></h3>
         */
        get: operations["MusicTrackController_getTracks"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/music/stream/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ Stream a music track.
         * @description Stream a music track using either direct stream or transcoding.<br /><hr /><h3>🛡️ Requires Capabilities: <code>MusicTracks.Play</code></h3>
         */
        get: operations["MusicTrackController_streamMusicTrack"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/library": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * 🛡️ Create a new library.
         * @description <h3>🛡️ Requires Capabilities: <code>Libraries.Create</code></h3>
         */
        post: operations["LibraryController_createLibrary"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/libraries": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ Get the current user's all libraries.
         * @description <h3>🛡️ Requires Capabilities: <code>Libraries.Read</code></h3>
         */
        get: operations["LibraryController_getLibraries"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/library/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ Get a library.
         * @description <h3>🛡️ Requires Capabilities: <code>Libraries.Read</code></h3>
         */
        get: operations["LibraryController_getLibrary"];
        put?: never;
        post?: never;
        /**
         * 🛡️ Delete a library.
         * @description <h3>🛡️ Requires Capabilities: <code>Libraries.Delete</code></h3>
         */
        delete: operations["LibraryController_deleteLibrary"];
        options?: never;
        head?: never;
        /**
         * 🛡️ Update a library.
         * @description <h3>🛡️ Requires Capabilities: <code>Libraries.Update</code></h3>
         */
        patch: operations["LibraryController_updateLibrary"];
        trace?: never;
    };
    "/api/v1/music/release/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ Get a single music release.
         * @description <h3>🛡️ Requires Capabilities: <code>MusicReleases.Read</code></h3>
         */
        get: operations["MusicReleaseController_getMusicArtist"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/music/releases": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ Query music releases.
         * @description <h3>🛡️ Requires Capabilities: <code>MusicReleases.Read</code></h3>
         */
        get: operations["MusicReleaseController_getMusicReleases"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/music/releases/{id}/cover": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ Get the cover image of a release.
         * @description <h3>🛡️ Requires Capabilities: <code>MusicReleases.Read</code></h3>
         */
        get: operations["MusicReleaseController_getReleaseCoverBlob"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/music/artist/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ Get a single music artist.
         * @description <h3>🛡️ Requires Capabilities: <code>MusicArtists.Read</code></h3>
         */
        get: operations["MusicArtistController_getMusicArtist"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/music/artists": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ Query music artists.
         * @description <h3>🛡️ Requires Capabilities: <code>MusicArtists.Read</code></h3>
         */
        get: operations["MusicArtistController_getMusicArtists"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/ratings": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ Query ratings for the currently logged in user.
         * @description <h3>🛡️ Requires Capabilities: <code>Ratings.Read</code></h3>
         */
        get: operations["RatingController_queryRatings"];
        /**
         * 🛡️ Set a rating for a media item.
         * @description <h3>🛡️ Requires Capabilities: <code>Ratings.Create</code></h3>
         */
        put: operations["RatingController_setRating"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/ratings/{mediaType}/{mediaId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /**
         * 🛡️ Remove a rating for a media item.
         * @description <h3>🛡️ Requires Capabilities: <code>Ratings.Delete</code></h3>
         */
        delete: operations["RatingController_deleteRating"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/music/genre/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ Get a single music genre.
         * @description <h3>🛡️ Requires Capabilities: <code>MusicGenres.Read</code></h3>
         */
        get: operations["MusicGenreController_getMusicArtist"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/photos": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ Get your photos.
         * @description <h3>🛡️ Requires Capabilities: <code>Photos.Read</code></h3>
         */
        get: operations["PhotoController_getPhotos"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/photos/coordinates": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ Get the coordinates of every geotagged photo.
         * @description Photos that carry no coordinates are omitted, and no relations are joined, so a whole library fits in one response.<br /><hr /><h3>🛡️ Requires Capabilities: <code>Photos.Read</code></h3>
         */
        get: operations["PhotoController_getPhotoCoordinates"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/photos/count": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ Count your photos.
         * @description <h3>🛡️ Requires Capabilities: <code>Photos.Read</code></h3>
         */
        get: operations["PhotoController_countPhotos"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/photo/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ Get data about a photo.
         * @description <h3>🛡️ Requires Capabilities: <code>Photos.Read</code></h3>
         */
        get: operations["PhotoController_getPhoto"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /**
         * 🛡️ Update a photo.
         * @description <h3>🛡️ Requires Capabilities: <code>Photos.Update</code></h3>
         */
        patch: operations["PhotoController_updatePhoto"];
        trace?: never;
    };
    "/api/v1/photo/{id}/blob": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ Get a photo blob.
         * @description <h3>🛡️ Requires Capabilities: <code>Photos.Read</code></h3>
         */
        get: operations["PhotoController_getPhotoBlob"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/photo/{id}/thumbnail": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ Get a photo thumbnail.
         * @description <h3>🛡️ Requires Capabilities: <code>Photos.Read</code></h3>
         */
        get: operations["PhotoController_getReleaseCoverBlob"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/photo-album/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ Get a single photo album.
         * @description <h3>🛡️ Requires Capabilities: <code>PhotoAlbums.Read</code></h3>
         */
        get: operations["PhotoAlbumController_getPhotoAlbum"];
        put?: never;
        post?: never;
        /**
         * 🛡️ Delete a photo album.
         * @description <h3>🛡️ Requires Capabilities: <code>PhotoAlbums.Delete</code></h3>
         */
        delete: operations["PhotoAlbumController_deletePhotoAlbum"];
        options?: never;
        head?: never;
        /**
         * 🛡️ Update a photo album.
         * @description <h3>🛡️ Requires Capabilities: <code>PhotoAlbums.Update</code></h3>
         */
        patch: operations["PhotoAlbumController_updatePhotoAlbum"];
        trace?: never;
    };
    "/api/v1/photo-albums": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ Get your photo albums.
         * @description <h3>🛡️ Requires Capabilities: <code>PhotoAlbums.Read</code></h3>
         */
        get: operations["PhotoAlbumController_getPhotoAlbums"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/photo-albums/count": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ Count your photo albums.
         * @description <h3>🛡️ Requires Capabilities: <code>PhotoAlbums.Read</code></h3>
         */
        get: operations["PhotoAlbumController_countPhotoAlbums"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/photo-album": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * 🛡️ Create a new photo album.
         * @description <h3>🛡️ Requires Capabilities: <code>PhotoAlbums.Create</code></h3>
         */
        post: operations["PhotoAlbumController_createPhotoAlbum"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/photo-album/{id}/entries": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ Get photo album entries.
         * @description <h3>🛡️ Requires Capabilities: <code>PhotoAlbums.Read</code></h3>
         */
        get: operations["PhotoAlbumController_getPhotoAlbumEntries"];
        put?: never;
        /**
         * 🛡️ Add photos to a photo album.
         * @description Photos already in the album, and photo IDs that address nothing, are reported as skipped rather than rejected.<br /><hr /><h3>🛡️ Requires Capabilities: <code>PhotoAlbums.Update</code></h3>
         */
        post: operations["PhotoAlbumController_addPhotoAlbumEntries"];
        /**
         * 🛡️ Remove photos from a photo album.
         * @description Photos that are not in the album are ignored. Removing the featured photo promotes another of the album's photos in its place.<br /><hr /><h3>🛡️ Requires Capabilities: <code>PhotoAlbums.Update</code></h3>
         */
        delete: operations["PhotoAlbumController_removePhotoAlbumEntries"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/photo-album/{id}/featured": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * 🛡️ Set the featured photo of a photo album.
         * @description <h3>🛡️ Requires Capabilities: <code>PhotoAlbums.Update</code></h3>
         */
        put: operations["PhotoAlbumController_setFeaturedPhoto"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/thumbnails": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /**
         * 🛡️ Delete all cached thumbnails files.
         * @description <h3>🛡️ Requires Capabilities: <code>Indexing.Deindex</code></h3>
         */
        delete: operations["ThumbnailController_deleteThumbnailFileCache"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/job": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * 🛡️ Create a new job.
         * @description The job will automatically start running.<br /><hr /><h3>🛡️ Requires Capabilities: <code>Jobs.Create</code></h3>
         */
        post: operations["JobController_createJob"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/jobs": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ Fetch server jobs.
         * @description <h3>🛡️ Requires Capabilities: <code>Jobs.Read</code></h3>
         */
        get: operations["JobController_getJobs"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/job/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ Get a single job.
         * @description <h3>🛡️ Requires Capabilities: <code>Jobs.Read</code></h3>
         */
        get: operations["JobController_getJob"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /**
         * 🛡️ Control a job.
         * @description Control a job by updating its status. Pausing will only kick in between the next job tasks, resuming is instant.<br /><hr /><h3>🛡️ Requires Capabilities: <code>Jobs.Operate</code></h3>
         */
        patch: operations["JobController_updateJob"];
        trace?: never;
    };
    "/api/v1/job/{id}/tasks": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ Get a job's tasks.
         * @description <h3>🛡️ Requires Capabilities: <code>Jobs.Read</code></h3>
         */
        get: operations["JobController_getJobTasks"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/jobs/types": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ Get all job types.
         * @description <h3>🛡️ Requires Capabilities: <code>Jobs.Read</code></h3>
         */
        get: operations["JobController_getJobTypes"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/music/track/{id}/waveform": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ Get the waveform of a music track.
         * @description Returns the stored waveform data for a track. When no current waveform exists yet, responds with 202 and begins generating one; a `music.waveform_ready` server-sent event announces the result.<br /><hr /><h3>🛡️ Requires Capabilities: <code>MusicTracks.Read</code></h3>
         */
        get: operations["WaveformController_getMusicTrackWaveform"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/backups": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ Get this server's backups.
         * @description <h3>🛡️ Requires Capabilities: <code>Backups.Read</code></h3>
         */
        get: operations["BackupController_getBackupConfigs"];
        put?: never;
        /**
         * 🛡️ Set up a backup.
         * @description Issues this server's backup credential from Cardinal Cloud, registers the backup, and saves its schedule. Requires the cloud account JWT header. An encrypted backup returns its recovery kit in the response, which is the only time it can be read.<br /><hr /><h3>🛡️ Requires Capabilities: <code>Backups.Create</code></h3>
         */
        post: operations["BackupController_createBackupConfig"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/backups/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ Get a backup.
         * @description <h3>🛡️ Requires Capabilities: <code>Backups.Read</code></h3>
         */
        get: operations["BackupController_getBackupConfig"];
        put?: never;
        post?: never;
        /**
         * 🛡️ Delete a backup.
         * @description Deletes the backup here and flags its stored data for removal by the backup service.<br /><hr /><h3>🛡️ Requires Capabilities: <code>Backups.Delete</code></h3>
         */
        delete: operations["BackupController_deleteBackupConfig"];
        options?: never;
        head?: never;
        /**
         * 🛡️ Update a backup.
         * @description Changes the schedule, the libraries, the sections, or whether the backup is enabled. The storage class and the encryption choice are fixed when the backup is created.<br /><hr /><h3>🛡️ Requires Capabilities: <code>Backups.Update</code></h3>
         */
        patch: operations["BackupController_updateBackupConfig"];
        trace?: never;
    };
    "/api/v1/backups/{id}/reset": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * 🛡️ Reset a backup.
         * @description Returns this server to never having had a backup. The backup service is asked to release the stored data first, and only once it agrees is the local configuration — the schedule, the sections and the key to an encrypted backup — deleted. A backup that has stored something answers with the date its data is scheduled to be removed; one that never finished a run is removed outright and answers with no date.<br /><hr /><h3>🛡️ Requires Capabilities: <code>Backups.Delete</code></h3>
         */
        post: operations["BackupController_resetBackup"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/backups/{id}/status": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ Get a backup's status.
         * @description <h3>🛡️ Requires Capabilities: <code>Backups.Read</code></h3>
         */
        get: operations["BackupController_getStatus"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/backups/{id}/snapshots": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ List a backup's snapshots.
         * @description Answers from the backup service are passed through untouched, including its refusals. The service pages its snapshots and this returns its first page.<br /><hr /><h3>🛡️ Requires Capabilities: <code>Backups.Read</code></h3>
         */
        get: operations["BackupController_listSnapshots"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/backups/{id}/run": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * 🛡️ Back up now.
         * @description Queues a backup run. Refuses while a run of this backup is already queued or in progress.<br /><hr /><h3>🛡️ Requires Capabilities: <code>Backups.Operate</code></h3>
         */
        post: operations["BackupController_triggerBackup"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/backups/{id}/restore": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * 🛡️ Restore a snapshot.
         * @description Queues a restore of one snapshot. A passphrase is only needed when this server holds no key for an encrypted backup; it is handed to the restore in memory and never stored.<br /><hr /><h3>🛡️ Requires Capabilities: <code>Backups.Operate</code></h3>
         */
        post: operations["BackupController_triggerRestore"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/music/history": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ Query playback history for the currently logged in user.
         * @description <h3>🛡️ Requires Capabilities: <code>MusicHistory.Read</code></h3>
         */
        get: operations["MusicHistoryController_queryPlaybackHistory"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /**
         * 🛡️ Save playback history.
         * @description <h3>🛡️ Requires Capabilities: <code>MusicHistory.Create</code></h3>
         */
        patch: operations["MusicHistoryController_createPlaybackHistoryEntry"];
        trace?: never;
    };
    "/api/v1/notifications": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ Query notifications for the currently logged in user.
         * @description <h3>🛡️ Requires Capabilities: <code>Notifications.Read</code></h3>
         */
        get: operations["NotificationController_queryNotifications"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/notifications/read-all": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * 🛡️ Mark all of the current user's notifications read.
         * @description <h3>🛡️ Requires Capabilities: <code>Notifications.Update</code></h3>
         */
        post: operations["NotificationController_markAllRead"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/notifications/{notificationId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /**
         * 🛡️ Mark a notification read or unread.
         * @description <h3>🛡️ Requires Capabilities: <code>Notifications.Update</code></h3>
         */
        patch: operations["NotificationController_updateNotification"];
        trace?: never;
    };
    "/api/v1/invitations/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ Get data about an invitation.
         * @description <h3>🛡️ Requires Capabilities: <code>Invitations.Read</code></h3>
         */
        get: operations["InvitationController_getInvitation"];
        put?: never;
        post?: never;
        /**
         * 🛡️ Delete a new invitation.
         * @description <h3>🛡️ Requires Capabilities: <code>Invitations.Delete</code></h3>
         */
        delete: operations["InvitationController_deleteInvitation"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/invitations": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ Query invitations.
         * @description <h3>🛡️ Requires Capabilities: <code>Invitations.Read</code></h3>
         */
        get: operations["InvitationController_queryInvitations"];
        put?: never;
        /**
         * 🛡️ Create a new invitation.
         * @description <h3>🛡️ Requires Capabilities: <code>Invitations.Create</code></h3>
         */
        post: operations["InvitationController_createInvitation"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/users/{id}/personal-access-tokens": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ List a user's personal access tokens.
         * @description Token secrets are shown once, when the token is created, and are never returned again.<br /><hr /><h3>🛡️ Requires Capabilities: <code>PersonalAccessTokens.Read</code></h3>
         */
        get: operations["PersonalAccessTokenController_listTokens"];
        put?: never;
        /**
         * 🛡️ Create a personal access token for a user.
         * @description The response carries the token secret. It is not stored and cannot be shown again.<br /><hr /><h3>🛡️ Requires Capabilities: <code>PersonalAccessTokens.Create</code></h3>
         */
        post: operations["PersonalAccessTokenController_createToken"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/users/{id}/personal-access-tokens/{tokenId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /**
         * 🛡️ Revoke a personal access token.
         * @description <h3>🛡️ Requires Capabilities: <code>PersonalAccessTokens.Delete</code></h3>
         */
        delete: operations["PersonalAccessTokenController_revokeToken"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/playback-queues/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Get a queue.
         * @description <h3>🛡️ Requires Capabilities: None</h3>
         */
        get: operations["PlaybackQueueController_getPlaybackQueue"];
        put?: never;
        post?: never;
        /**
         * Delete a queue.
         * @description <h3>🛡️ Requires Capabilities: None</h3>
         */
        delete: operations["PlaybackQueueController_deletePlaybackQueue"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/playback-queues": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Query queues.
         * @description <h3>🛡️ Requires Capabilities: None</h3>
         */
        get: operations["PlaybackQueueController_queryPlaybackQueues"];
        put?: never;
        /**
         * Create a new queue.
         * @description <h3>🛡️ Requires Capabilities: None</h3>
         */
        post: operations["PlaybackQueueController_createPlaybackQueue"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/playback-queues/{id}/items": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Query queues.
         * @description <h3>🛡️ Requires Capabilities: None</h3>
         */
        get: operations["PlaybackQueueController_queryPlaybackQueueItems"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/playback-queues/{id}/items/{queueItemId}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        /**
         * Move a queue item behind another one.
         * @description <h3>🛡️ Requires Capabilities: None</h3>
         */
        patch: operations["PlaybackQueueController_movePlaybackQueueItem"];
        trace?: never;
    };
    "/api/v1/playback-queues/{id}/extend": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Add items to a queue.
         * @description <h3>🛡️ Requires Capabilities: None</h3>
         */
        post: operations["PlaybackQueueController_extend"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/popularity/stats": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ Get this server's Popularity Data Pool contribution stats.
         * @description <h3>🛡️ Requires Capabilities: <code>ServerSettings.Read</code></h3>
         */
        get: operations["PopularityController_getStats"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/music/spotlight/artist": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ Get the artist spotlight for the current user: a personal artist pick with the reason it was picked.
         * @description <h3>🛡️ Requires Capabilities: <code>MusicArtists.Read</code></h3>
         */
        get: operations["RecommendationController_getArtistSpotlight"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/music/spotlight/release": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ Get the release spotlight for the current user: a personal release pick with the reason it was picked.
         * @description <h3>🛡️ Requires Capabilities: <code>MusicReleases.Read</code></h3>
         */
        get: operations["RecommendationController_getReleaseSpotlight"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/music/spotlight/track": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ Get the track spotlight for the current user: a personal track pick with the reason it was picked.
         * @description <h3>🛡️ Requires Capabilities: <code>MusicTracks.Read</code></h3>
         */
        get: operations["RecommendationController_getTrackSpotlight"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/telemetry": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Submit telemetry events.
         * @description Accepted and forwarded only while the server-wide telemetry setting is on, otherwise discarded. Always answers 202.<br /><hr /><h3>🛡️ Requires Capabilities: None</h3>
         */
        post: operations["TelemetryController_ingest"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/port-mapper/status": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ Get the UPnP port mapping status.
         * @description <h3>🛡️ Requires Capabilities: <code>ServerSettings.Read</code></h3>
         */
        get: operations["PortMapperController_getStatus"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/port-mapper/settings": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /**
         * 🛡️ Update the UPnP port mapping setting.
         * @description Enables or disables automatic port forwarding. Enabling maps the port immediately when the Remote Access listener is already running.<br /><hr /><h3>🛡️ Requires Capabilities: <code>ServerSettings.Update</code></h3>
         */
        put: operations["PortMapperController_updateSettings"];
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/connect/enable": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * 🛡️ Enable Remote Access.
         * @description Issues a Remote Access credential from Cardinal Cloud for this server and opens the control channel. Requires the cloud account JWT header.<br /><hr /><h3>🛡️ Requires Capabilities: <code>ServerSettings.Update</code></h3>
         */
        post: operations["ConnectSDKController_enable"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/connect/disable": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * 🛡️ Disable Remote Access.
         * @description Closes the control channel and disables Remote Access. When the cloud account JWT header is present, the Remote Access credential is also revoked with Cardinal Cloud.<br /><hr /><h3>🛡️ Requires Capabilities: <code>ServerSettings.Update</code></h3>
         */
        post: operations["ConnectSDKController_disable"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/connect/status": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ Get the Remote Access status.
         * @description <h3>🛡️ Requires Capabilities: <code>ServerSettings.Read</code></h3>
         */
        get: operations["ConnectSDKController_status"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/connect/vanity/availability": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ Check whether a vanity hostname is available.
         * @description Answers from the Remote Access Server are passed through untouched, including its refusals: <code>422 invalid_name</code>, <code>409 name_unavailable</code> / <code>label_limit_reached</code>, <code>429 rename_cooldown</code>, <code>402 cert_unavailable</code> and <code>503 vanity_disabled</code>.<br /><hr /><h3>🛡️ Requires Capabilities: <code>ServerSettings.Update</code></h3>
         */
        get: operations["ConnectSDKController_vanityAvailability"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/connect/vanity": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ Get this server's vanity hostnames.
         * @description Answers from the Remote Access Server are passed through untouched, including its refusals: <code>422 invalid_name</code>, <code>409 name_unavailable</code> / <code>label_limit_reached</code>, <code>429 rename_cooldown</code>, <code>402 cert_unavailable</code> and <code>503 vanity_disabled</code>.<br /><hr /><h3>🛡️ Requires Capabilities: <code>ServerSettings.Update</code></h3>
         */
        get: operations["ConnectSDKController_vanity"];
        /**
         * 🛡️ Claim a vanity hostname for this server.
         * @description Answers from the Remote Access Server are passed through untouched, including its refusals: <code>422 invalid_name</code>, <code>409 name_unavailable</code> / <code>label_limit_reached</code>, <code>429 rename_cooldown</code>, <code>402 cert_unavailable</code> and <code>503 vanity_disabled</code>.<br /><hr /><h3>🛡️ Requires Capabilities: <code>ServerSettings.Update</code></h3>
         */
        put: operations["ConnectSDKController_setVanity"];
        post?: never;
        /**
         * 🛡️ Release one of this server's vanity hostnames.
         * @description Answers from the Remote Access Server are passed through untouched, including its refusals: <code>422 invalid_name</code>, <code>409 name_unavailable</code> / <code>label_limit_reached</code>, <code>429 rename_cooldown</code>, <code>402 cert_unavailable</code> and <code>503 vanity_disabled</code>.<br /><hr /><h3>🛡️ Requires Capabilities: <code>ServerSettings.Update</code></h3>
         */
        delete: operations["ConnectSDKController_releaseVanity"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/cors-origins": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * 🛡️ Get the custom CORS origins.
         * @description Get the user-configured origins that are allowed to use the API, in addition to the built-in allowlist.<br /><hr /><h3>🛡️ Requires Capabilities: <code>ServerSettings.Read</code></h3>
         */
        get: operations["CorsController_getCorsOrigins"];
        put?: never;
        /**
         * 🛡️ Add a custom CORS origin.
         * @description <h3>🛡️ Requires Capabilities: <code>ServerSettings.Update</code></h3>
         */
        post: operations["CorsController_addCorsOrigin"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/cors-origins/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /**
         * 🛡️ Delete a custom CORS origin.
         * @description <h3>🛡️ Requires Capabilities: <code>ServerSettings.Update</code></h3>
         */
        delete: operations["CorsController_deleteCorsOrigin"];
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
}
export type webhooks = Record<string, never>;
export interface components {
    schemas: {
        ServerSetupDto: {
            theme?: string;
            serverName?: string;
            sendAnonymousUsageData?: boolean;
            ssoToken?: string;
        };
        ServerResetDto: {
            /** @enum {string} */
            type: "media" | "factory";
            /** @enum {string} */
            validationString: "Deindex media" | "Factory reset";
        };
        LoginDetails: {
            userId?: string;
            username?: string;
            password?: string;
            cardinalJWT?: string;
        };
        LoginResponse: {
            JWT: string;
            user: Record<string, unknown>;
            cloudJWT?: string;
            cloudUser?: Record<string, unknown>;
            refreshToken?: string;
            scope?: Record<string, unknown>;
        };
        GetAppSettingsResponse: {
            /** @default {} */
            settings: Record<string, unknown>;
        };
        UpsertSettings: {
            /** @enum {string} */
            app?: "admin" | "music" | "photos" | "cinema";
            /** @default {} */
            settings: Record<string, unknown>;
        };
        UpsertSettingsResponse: {
            /** @default {} */
            updated: Record<string, unknown>;
        };
        GetUserResponse: {
            cardinalUser?: Record<string, unknown>;
            localUser: Record<string, unknown>;
        };
        UpdateUserDto: {
            enabled?: boolean;
            password?: string;
        };
        User: {
            userId: string;
            cardinalId?: string;
            cachedCloudUser: {
                /** @enum {string} */
                subscription?: "free" | "early_adopter" | "starter" | "pro" | "ultimate";
            };
            /** Format: date-time */
            cachedCloudUserAt?: string;
            enabled?: boolean;
            role: string;
            designation?: string;
            activityStatus?: string;
            /** Format: date-time */
            activityStatusUpdatedAt?: string;
            roles: components["schemas"]["RoleAssignment"][];
            username?: string;
            password?: string;
            id: number;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
            /** Format: date-time */
            deletedAt: string;
        };
        RoleAssignment: {
            id: number;
            user: components["schemas"]["User"];
            role: string;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
            /** Format: date-time */
            deletedAt: string;
        };
        CreateUser: {
            cardinalJWT?: string;
            username?: string;
            password?: string;
            role: Record<string, unknown>;
        };
        AssignRolesDto: {
            /** @default [] */
            userIds: string[];
        };
        StateChangeActionDto: {
            /** @enum {string} */
            action: "pause" | "resume" | "stop";
        };
        CreateRunDto: {
            indexMusic: boolean;
            indexPhotos: boolean;
            indexMovies: boolean;
            indexTV: boolean;
            /** @enum {string} */
            type: "quick" | "full";
        };
        Run: {
            runId: string;
            file?: components["schemas"]["File"][];
            status: string;
            /** Format: date-time */
            completedAt: string;
            type: string;
            id: number;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
            /** Format: date-time */
            deletedAt: string;
        };
        MusicGenre: {
            releases?: components["schemas"]["MusicRelease"][];
            musicGenreId: string;
            name?: string;
            id: number;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
            /** Format: date-time */
            deletedAt: string;
        };
        MusicReleaseMetadata: {
            release: components["schemas"]["MusicRelease"];
            metadataType?: Record<string, unknown>;
            metadataFormat?: Record<string, unknown>;
            metaKey: string;
            metaValue?: string;
            id: number;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
            /** Format: date-time */
            deletedAt: string;
        };
        MusicReleaseThumbnail: {
            thumbnailId: string;
            absolutePath: string | null;
            relativeSrc: string | null;
            size: string;
            format: string;
            width: number;
            height: number;
            bytes: number;
            release: components["schemas"]["MusicRelease"];
            id: number;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
            /** Format: date-time */
            deletedAt: string;
        };
        MusicRelease: {
            tracks?: components["schemas"]["MusicTrack"][];
            artist?: components["schemas"]["MusicArtist"];
            artists?: components["schemas"]["MusicArtist"][];
            genres?: components["schemas"]["MusicGenre"][];
            musicReleaseId: string;
            title?: string;
            sortTitle?: string;
            /** @enum {string} */
            releaseType?: "album" | "ep" | "single" | "compilation" | "soundtrack" | "live" | "remix" | "dj-mix" | "broadcast" | "demo";
            metadata?: components["schemas"]["MusicReleaseMetadata"][];
            thumbnails?: components["schemas"]["MusicReleaseThumbnail"][];
            id: number;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
            /** Format: date-time */
            deletedAt: string;
        };
        MusicArtistMetadata: {
            musicTrack: components["schemas"]["MusicArtist"];
            metadataType?: Record<string, unknown>;
            metadataFormat?: Record<string, unknown>;
            metaKey: string;
            metaValue?: string;
            id: number;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
            /** Format: date-time */
            deletedAt: string;
        };
        MusicArtist: {
            tracks?: components["schemas"]["MusicTrack"][];
            releases?: components["schemas"]["MusicRelease"][];
            musicArtistId: string;
            name?: string;
            sortName?: string;
            metadata?: components["schemas"]["MusicArtistMetadata"][];
            id: number;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
            /** Format: date-time */
            deletedAt: string;
        };
        MusicTrackMetadata: {
            track: components["schemas"]["MusicTrack"];
            metadataType?: Record<string, unknown>;
            metadataFormat?: Record<string, unknown>;
            metaKey: string;
            metaValue?: string;
            id: number;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
            /** Format: date-time */
            deletedAt: string;
        };
        Library: {
            id: number;
            libraryId: string;
            name: string;
            paths: string[];
            user: components["schemas"]["User"];
            playbackQueues: components["schemas"]["PlaybackQueue"][];
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
            /** Format: date-time */
            deletedAt: string;
        };
        PlaybackQueue: {
            queueId: string;
            user: components["schemas"]["User"];
            /** @enum {string} */
            type: "static" | "dynamic";
            /** @enum {string} */
            dynamicType: "true_shuffle" | "house_mix" | "encore" | "undertow" | "fresh_music" | "fresh_release";
            /** @enum {string} */
            seedMediaType?: "music_release" | "music_artist";
            seedMediaId?: string;
            libraries: components["schemas"]["Library"][];
            items?: components["schemas"]["PlaybackQueueItem"][];
            id: number;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
            /** Format: date-time */
            deletedAt: string;
        };
        PlaybackQueueItem: {
            queueItemId: string;
            queue: components["schemas"]["PlaybackQueue"];
            history?: components["schemas"]["MusicHistory"];
            mediaType: string;
            mediaId: string;
            position: number;
            id: number;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
            /** Format: date-time */
            deletedAt: string;
        };
        MusicHistory: {
            playbackEntryId: string;
            progress: number;
            track: components["schemas"]["MusicTrack"];
            queueItem?: components["schemas"]["PlaybackQueueItem"];
            user: components["schemas"]["User"];
            id: number;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
            /** Format: date-time */
            deletedAt: string;
        };
        MusicTrackWaveform: {
            track: components["schemas"]["MusicTrack"];
            version: number;
            binCount: number;
            data: Record<string, unknown>;
            integratedLufs?: number;
            truePeakDb?: number;
            silenceLeadIn?: number;
            silenceLeadOut?: number;
            id: number;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
            /** Format: date-time */
            deletedAt: string;
        };
        MusicTrack: {
            file: components["schemas"]["File"];
            artists: components["schemas"]["MusicArtist"][];
            release: components["schemas"]["MusicRelease"];
            musicTrackId: string;
            title?: string;
            sortTitle?: string;
            trackNumber?: number;
            discNumber?: number;
            duration?: number;
            bitrate?: number;
            metadata?: components["schemas"]["MusicTrackMetadata"][];
            history?: components["schemas"]["MusicHistory"][];
            waveform?: components["schemas"]["MusicTrackWaveform"];
            id: number;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
            /** Format: date-time */
            deletedAt: string;
        };
        PhotoMetadata: {
            photo: components["schemas"]["Photo"];
            metadataType?: string;
            metadataFormat?: string;
            metaKey: string;
            metaValue?: string;
            id: number;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
            /** Format: date-time */
            deletedAt: string;
        };
        PhotoThumbnail: {
            thumbnailId: string;
            absolutePath: string | null;
            relativeSrc: string | null;
            size: string;
            format: string;
            width: number;
            height: number;
            bytes: number;
            photo: components["schemas"]["Photo"];
            id: number;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
            /** Format: date-time */
            deletedAt: string;
        };
        PhotoVariation: {
            variationId: string;
            absolutePath: string | null;
            relativeSrc: string | null;
            format: string;
            bytes: number;
            photo: components["schemas"]["Photo"];
            id: number;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
            /** Format: date-time */
            deletedAt: string;
        };
        PhotoAlbumMetadata: {
            photoAlbum: components["schemas"]["PhotoAlbum"];
            metaKey: string;
            metaValue?: string;
            id: number;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
            /** Format: date-time */
            deletedAt: string;
        };
        PhotoAlbum: {
            user?: components["schemas"]["User"];
            photoAlbumId: string;
            name: string;
            entries: components["schemas"]["PhotoAlbumEntry"][];
            metadata: components["schemas"]["PhotoAlbumMetadata"][];
            id: number;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
            /** Format: date-time */
            deletedAt: string;
        };
        PhotoAlbumEntry: {
            photoAlbumEntryId: string;
            photo: components["schemas"]["Photo"];
            photoAlbum: components["schemas"]["PhotoAlbum"];
            featured: boolean;
            id: number;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
            /** Format: date-time */
            deletedAt: string;
        };
        Photo: {
            photoId: string;
            file: components["schemas"]["File"];
            metadata: components["schemas"]["PhotoMetadata"][];
            thumbnail: components["schemas"]["PhotoThumbnail"][];
            variations: components["schemas"]["PhotoVariation"][];
            photoAlbumEntries: components["schemas"]["PhotoAlbumEntry"][];
            timestamp: number;
            /** Format: date-time */
            takenAt: string;
            takenOnDay: string;
            /** Format: date-time */
            modifiedAt: string;
            width: number;
            height: number;
            orientation: string;
            deviceMake: string;
            deviceModel: string;
            gpsLat: number;
            gpsLng: number;
            gpsLatRef: string;
            gpsLngRef: string;
            gpsAltitude: string;
            gpsTime: string;
            gpsDate: string;
            id: number;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
            /** Format: date-time */
            deletedAt: string;
        };
        Job: {
            jobId: string;
            user?: components["schemas"]["User"];
            run: components["schemas"]["Run"];
            /** @enum {string} */
            type: "album_art_thumbnails" | "photo_variations" | "photo_thumbnails" | "generate_waveforms" | "cloud_backup" | "cloud_restore";
            /** @enum {string} */
            status: "draft" | "preparing" | "in_queue" | "running" | "paused" | "canceled" | "completed" | "errored";
            parameters?: Record<string, unknown>;
            tasks?: components["schemas"]["JobTask"][];
            completedTasks: number;
            remainingTasks: number;
            totalTasks: number;
            /** Format: date-time */
            completedAt: string;
            errorMessage: string;
            id: number;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
            /** Format: date-time */
            deletedAt: string;
        };
        JobTask: {
            jobTaskId: string;
            job?: components["schemas"]["Job"];
            file?: components["schemas"]["File"];
            /** @enum {string} */
            type: "create_album_artwork_thumbnail" | "create_photo_thumbnail" | "heic_to_jpeg" | "generate_track_waveform" | "upload_file" | "restore_file";
            target: string;
            /** @enum {string} */
            status: "draft" | "in_queue" | "running" | "paused" | "canceled" | "completed" | "errored";
            /** Format: date-time */
            completedAt: string;
            errorMessage: string;
            results?: Record<string, unknown>;
            id: number;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
            /** Format: date-time */
            deletedAt: string;
        };
        File: {
            user: components["schemas"]["User"];
            run: components["schemas"]["Run"];
            musicTrack?: components["schemas"]["MusicTrack"][];
            photo?: components["schemas"]["Photo"];
            fileId: string;
            jobTasks: components["schemas"]["JobTask"][];
            absolutePath: string;
            relativePath: string;
            mimeType?: string;
            extension: string;
            app: string;
            mediaType: string;
            size: number;
            /** Format: date-time */
            mtime?: string;
            contentHash?: string;
            /** Format: date-time */
            hashedAt?: string;
            /** Format: date-time */
            lastSeen: string;
            id: number;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
            /** Format: date-time */
            deletedAt: string;
        };
        MusicTrackComputed: {
            file: components["schemas"]["File"];
            artists: components["schemas"]["MusicArtist"][];
            release: components["schemas"]["MusicRelease"];
            musicTrackId: string;
            title?: string;
            sortTitle?: string;
            trackNumber?: number;
            discNumber?: number;
            duration?: number;
            bitrate?: number;
            metadata?: components["schemas"]["MusicTrackMetadata"][];
            history?: components["schemas"]["MusicHistory"][];
            waveform?: components["schemas"]["MusicTrackWaveform"];
            id: number;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
            /** Format: date-time */
            deletedAt: string;
            numEntries?: number;
            playCount?: number;
            rating?: number | null;
        };
        CreateLibraryDto: {
            name: string;
            paths: string[];
        };
        UpdateLibraryBodyDto: {
            name?: string;
            paths?: string[];
        };
        SetRatingDto: {
            /** @enum {string} */
            mediaType: "music_track";
            mediaId: string;
            rating: number;
        };
        Rating: {
            ratingId: string;
            rating: number;
            mediaType: string;
            mediaId: string;
            user: components["schemas"]["User"];
            id: number;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
            /** Format: date-time */
            deletedAt: string;
        };
        UpdatePhotoBodyDto: {
            photoAlbums: number[];
        };
        PhotoAlbumComputed: {
            user?: components["schemas"]["User"];
            photoAlbumId: string;
            name: string;
            entries: components["schemas"]["PhotoAlbumEntry"][];
            metadata: components["schemas"]["PhotoAlbumMetadata"][];
            id: number;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
            /** Format: date-time */
            deletedAt: string;
            numEntries?: number;
            size?: number;
            thumbnails?: Record<string, unknown>[];
        };
        CreatePhotoAlbumDto: {
            name: string;
        };
        UpdatePhotoAlbumBodyDto: {
            name: string;
        };
        PhotoAlbumEntriesBodyDto: {
            photos: number[];
        };
        SetFeaturedPhotoBodyDto: {
            photo: number;
        };
        CreateJobDto: {
            /** @enum {string} */
            type: "album_art_thumbnails" | "photo_variations" | "photo_thumbnails" | "generate_waveforms" | "cloud_backup" | "cloud_restore";
            parameters?: Record<string, unknown>;
        };
        UpdateJobDto: {
            /** @enum {string} */
            status?: "draft" | "preparing" | "in_queue" | "running" | "paused" | "canceled" | "completed" | "errored";
            /** Format: date-time */
            completedAt?: string;
        };
        CreateBackupConfigDto: {
            name: string;
            /** @enum {string} */
            target?: "cardinal";
            scheduleEvery: number;
            /** @enum {string} */
            scheduleUnit: "hour" | "day" | "week" | "month";
            scheduleTimeOfDay?: string;
            libraryIds?: string[];
            sectionMusic?: boolean;
            sectionPhotos?: boolean;
            encrypted?: boolean;
            passphrase?: string;
            /** @enum {string} */
            storageClass?: "standard" | "long_term";
            enabled?: boolean;
        };
        BackupConfig: {
            backupConfigId: string;
            name: string;
            target: string;
            scheduleEvery: number;
            scheduleUnit: Record<string, unknown>;
            /** Format: date-time */
            scheduleAnchorAt: string;
            scheduleTimeOfDay?: string;
            libraryIds: string[];
            sectionMusic: boolean;
            sectionPhotos: boolean;
            encrypted: boolean;
            storageClass: Record<string, unknown>;
            enabled: boolean;
            catchUpMissedRuns: boolean;
            /** Format: date-time */
            lastRunAt?: string;
            /** Format: date-time */
            nextRunAt?: string | null;
            /** Format: date-time */
            lastSnapshotAt?: string;
            cloudBackupId?: string;
            id: number;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
            /** Format: date-time */
            deletedAt: string;
        };
        UpdateBackupConfigDto: {
            name?: string;
            scheduleEvery?: number;
            /** @enum {string} */
            scheduleUnit?: "hour" | "day" | "week" | "month";
            scheduleTimeOfDay?: string;
            libraryIds?: string[];
            sectionMusic?: boolean;
            sectionPhotos?: boolean;
            enabled?: boolean;
            /** @enum {string} */
            storageClass?: "standard" | "long_term";
            encrypted?: boolean;
        };
        TriggerRestoreDto: {
            snapshotId: string;
            passphrase?: string;
        };
        CreateMusicHistoryEntryDto: {
            seconds: number;
            trackId: string;
            queueItemId: string;
        };
        UpdateNotificationDto: {
            read: boolean;
        };
        Notification: {
            notificationId: string;
            user: components["schemas"]["User"];
            type: string;
            dedupKey: string;
            params?: Record<string, unknown>;
            body?: string;
            /** Format: date-time */
            readAt: string | null;
            id: number;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
            /** Format: date-time */
            deletedAt: string;
        };
        Invitation: {
            invitationId: string;
            /** Format: date-time */
            expiresAt?: string;
            createdBy: components["schemas"]["User"];
            invitee?: string;
            cloudLink: string;
            userFriendlyCode?: string;
            /** @enum {string} */
            type: "link" | "user";
            id: number;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
            /** Format: date-time */
            deletedAt: string;
        };
        CreateInvitationDto: Record<string, unknown>;
        CreatePersonalAccessTokenDto: {
            label: string;
            expiresAt?: string;
        };
        MovePlaybackQueueItemDto: {
            afterQueueItemId: string;
        };
        CreatePlaybackQueueDto: {
            /** @enum {string} */
            type: "static" | "dynamic";
            /** @enum {string} */
            dynamicType?: "true_shuffle" | "house_mix" | "encore" | "undertow" | "fresh_music" | "fresh_release";
            /** @enum {string} */
            seedMediaType?: "music_release" | "music_artist";
            seedMediaId?: string;
            libraries?: Record<string, unknown>[];
            staticItems?: Record<string, unknown>[];
        };
        ExtendPlaybackQueueDto: {
            /** @enum {string} */
            insert?: "next" | "end";
            items?: Record<string, unknown>[];
        };
        TelemetryEventDto: {
            /** @description Dot namespaced event identifier, eg. `page_view`. */
            type: string;
            /** @description Enumerated values describing the event. Anything free-form is dropped. */
            props?: {
                [key: string]: unknown;
            };
        };
        IngestTelemetryEventsDto: {
            events: components["schemas"]["TelemetryEventDto"][];
        };
        PortMapperStatusResponse: {
            /** @enum {string} */
            state: "disabled" | "not_attempted" | "active" | "failed";
            /** @description Why the mapping failed. Only present when the state is failed. */
            reason?: string;
            /** @description The router-reported external IP. Only present when the state is active. */
            externalIp?: string | null;
            /** @description Only present when the state is active. */
            externalPort?: number;
            /** @description Only present when the state is active. */
            internalPort?: number;
            /** @description ISO timestamp. Only present when the state is active. */
            leaseExpiresAt?: string;
            /** @description ISO timestamp. Only present when the state is failed. */
            lastAttemptAt?: string;
        };
        UpdatePortMapperSettingsDto: {
            /** @description Whether to automatically forward the Remote Access port with UPnP. Only works with host networking. */
            enabled: boolean;
        };
        ConnectHttpsStatus: {
            /**
             * @description State of the Remote Access HTTPS listener, which serves direct connections.
             * @enum {string}
             */
            state: "stopped" | "running" | "error";
            /** @description The port the listener is bound to, once running. */
            port: number | null;
            /** @description Expiry of the TLS certificate in use, ISO 8601. */
            certExpiresAt: string | null;
            /** @description Why the listener could not start or why cert material was rejected. */
            lastError: string | null;
        };
        ConnectStatusResponse: {
            /** @description Whether Remote Access is enabled on this server. */
            enabled: boolean;
            /**
             * @description Live state of the control channel to the Remote Access Server. `not_approved` means the cloud account is waiting on service access for a Remote Access feature, and `suspended` means the account is suspended; both retry on their own.
             * @enum {string}
             */
            state: "disconnected" | "connecting" | "connected" | "auth_failed" | "not_approved" | "suspended";
            /** @description The hostname assigned by the Remote Access Server, once registered. */
            hostname: string | null;
            /** @description The owner-chosen vanity hostname, once the certificate covers it. Preferred over `hostname` when set. */
            vanityHostname: string | null;
            /** @description Truncated SHA-256 fingerprint of the probe signing key, for support diagnostics. */
            signingKeyFingerprint: string | null;
            /** @description Expiry of the stored cloud credential, ISO 8601. */
            tokenExpiresAt: string | null;
            /** @description The externally reachable port advertised to the Remote Access Server. */
            publicPort: number | null;
            /** @description The URL clients use to reach this server directly. Null until a hostname is assigned. */
            directUrl: string | null;
            /** @description The URL clients use to reach this server through the relay. */
            relayUrl: string | null;
            /** @description State of the listener that answers direct connections. */
            https: components["schemas"]["ConnectHttpsStatus"];
        };
        VanityAvailabilityResponse: {
            /** @description The normalized label the answer is about. */
            name: string;
            /** @description Whether this server could claim the label right now. */
            available: boolean;
            /** @description Why not, when unavailable. Never says more than `name_unavailable`. */
            reason?: string;
        };
        VanityStatusResponse: {
            /** @description Every vanity label this server currently holds. */
            labels: string[];
            /** @description The label clients are pointed at, when one is set. */
            primary: string | null;
            /**
             * @description Where the certificate covering the labels stands. `pending` means the name is claimed but not yet on a certificate.
             * @enum {string|null}
             */
            state: "pending" | "live" | "failed" | null;
        };
        SetVanityNameDto: {
            /** @description The vanity label to claim for this server, without any domain suffix. */
            name: string;
        };
        CorsOrigin: {
            corsOriginId: string;
            origin: string;
            addedByUserId?: string;
            id: number;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
            /** Format: date-time */
            deletedAt: string;
        };
        AddCorsOriginDto: {
            /**
             * @description The origin to allow, as a well-formed http:// or https:// URL. Only the scheme, host, and port are kept.
             * @example https://birdhouse.example.com:8123
             */
            origin: string;
        };
    };
    responses: never;
    parameters: never;
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type $defs = Record<string, never>;
export interface operations {
    AppController_apiHome: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Lists all available versions of your API, and all endpoints across all versions of your API. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": unknown;
                };
            };
        };
    };
    AppController_getHealth: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /**
             * @description Returns the state of the server. If the server responds, then it's online.
             *           Responses will always have a 200 status. Possible states are:
             *           `normal`,  `not_setup.`
             */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": unknown;
                };
            };
        };
    };
    AppController_getCurrentReleaseChannel: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": Record<string, unknown>;
                };
            };
        };
    };
    AppController_getAvailableUpdates: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": unknown;
                };
            };
            /** @description Returns a 503 if the latest version cannot be fetched from the cloud, or if the server is running in development mode. */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    AppController_setup: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ServerSetupDto"];
            };
        };
        responses: {
            /** @description Returns an empty Created response on success. */
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The initial setup has already been completed. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    AppController_getInstance: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": unknown;
                };
            };
        };
    };
    AppController_getAppVersions: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": unknown;
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    AppController_reset: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ServerResetDto"];
            };
        };
        responses: {
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": boolean;
                };
            };
            /** @description Possible reasons: Request validation failed, see response for details; The validation phrase does not match the reset type. */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user lacks the capability for the requested reset type. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    AppController_ls: {
        parameters: {
            query: {
                rootDir: "music" | "photos" | "movies" | "tv";
                path?: string;
                removeFileNodes?: boolean;
                addEmptyNodes?: boolean;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": Record<string, unknown>;
                };
            };
            /** @description Possible reasons: Request validation failed, see response for details; Missing root directory. */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    DevController_getSetting: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                app: string;
                key: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    DevController_lastClaimAttempt: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    DevController_factoryReset: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    DevController_readOption: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                name: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    DevController_firstTimeSetup: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    DevController_createLocalUser: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    DevController_deleteLocalUser: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                userId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    DevController_grantRole: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    DevController_revokeRole: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    DevController_createLibrary: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    DevController_deleteLibrary: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                libraryId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    LoginController_login: {
        parameters: {
            query?: never;
            header?: {
                "cardinal-app"?: "admin" | "music" | "photos" | "cinema";
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["LoginDetails"];
            };
        };
        responses: {
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["LoginResponse"];
                };
            };
            /** @description Returns a 401 if there is an issue with the SSO token. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The Cardinal cloud could not be reached to verify the SSO token (code <code>cloud_unavailable</code>). */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    LoginController_refresh: {
        parameters: {
            query?: never;
            header?: {
                CardinalTolkien?: string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The authorization token is invalid; A cloud-linked account sent no cloud token, or one the cloud no longer accepts (code <code>cloud_token_required</code>). The local session is unaffected: sign back into the Cardinal account and retry. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The Cardinal cloud could not be reached to verify a cloud-linked account (code <code>cloud_unavailable</code>). Nothing about the session has changed. */
            503: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    LoginController_logout: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    SettingsController_getAppSettings: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description The Cardinal app to get settings for. */
                app: "admin" | "music" | "photos" | "cinema";
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["GetAppSettingsResponse"];
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    SettingsController_upsertSettings: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["UpsertSettings"];
            };
        };
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["UpsertSettingsResponse"];
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The payload changes a setting that belongs to the whole server and the user lacks ServerSettings.Update. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    EventController_sse: {
        parameters: {
            query?: {
                /**
                 * @deprecated
                 * @description The JWT, for EventSource implementations that cannot send an Authorization header.
                 */
                authorization?: unknown;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    PublicUserController_getPublicUsers: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": Record<string, unknown>[];
                };
            };
        };
    };
    UserController_getCurrentUser: {
        parameters: {
            query?: never;
            header?: {
                CardinalTolkien?: string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["GetUserResponse"];
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    UserController_updateCurrentUser: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["UpdateUserDto"];
            };
        };
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["User"];
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    UserController_getOwner: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": Record<string, unknown>;
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    UserController_getActiveUsers: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["User"][];
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    UserController_getUsers: {
        parameters: {
            query?: {
                roles?: boolean;
                sort?: "createdAt";
                take?: number;
                skip?: number;
                order?: "ASC" | "DESC";
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    UserController_createLocalUser: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreateUser"];
            };
        };
        responses: {
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["User"];
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    UserController_getUser: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": Record<string, unknown>;
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    UserController_updateUser: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["UpdateUserDto"];
            };
        };
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["User"];
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    LicensingController_getCurrentSubscription: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": Record<string, unknown>;
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    LicensingController_getSeats: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    RBACController_getRoleAssignments: {
        parameters: {
            query?: {
                userId?: string;
                sort?: "name";
                take?: number;
                skip?: number;
                order?: "ASC" | "DESC";
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["RoleAssignment"][];
                };
            };
            /** @description Possible reasons: Request validation failed, see response for details. */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    RBACController_assignRoles: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                role: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AssignRolesDto"];
            };
        };
        responses: {
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["RoleAssignment"][];
                };
            };
            /** @description Possible reasons: Request validation failed, see response for details. */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities; The role is non-assignable. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    RBACController_revokeRoles: {
        parameters: {
            query: {
                userIds: string[];
            };
            header?: never;
            path: {
                role: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["RoleAssignment"][];
                };
            };
            /** @description Possible reasons: Request validation failed, see response for details; You are attempting to update the Guest Account. */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    IndexingController_getState: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /**
             * @description The returned object will contain the state of the indexing service.
             *     Possible states are: `idle` `indexing` `paused`
             *     <!-- Leave this line empty -->
             */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": unknown;
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    IndexingController_changeState: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["StateChangeActionDto"];
            };
        };
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /**
             * @description Returns a 409 if the action is not compatible
             *     with the current indexing state. For example, sending `stop`
             *     while the server is `idle`.
             *     <!-- Leave this line empty -->
             */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    IndexingController_getDirectories: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": Record<string, unknown>;
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    IndexingController_getFileCounts: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": unknown;
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    IndexingController_getRunLogs: {
        parameters: {
            query: {
                runId: string;
                take?: number;
                skip?: number;
                order?: "ASC" | "DESC";
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    IndexingController_getRuns: {
        parameters: {
            query?: {
                take?: number;
                skip?: number;
                order?: "ASC" | "DESC";
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": unknown;
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    IndexingController_startManualIndexingRun: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreateRunDto"];
            };
        };
        responses: {
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Run"];
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    IndexingController_getFile: {
        parameters: {
            query?: {
                ids?: string[];
                library?: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["File"][];
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    IndexingController_deleteFiles: {
        parameters: {
            query: {
                ids: string[];
                hardDelete?: boolean;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Returns an object of file IDs and booleans, indicating whether each file was successfully deindexed. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": unknown;
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    IndexingController_seedIndexLarge: {
        parameters: {
            query: {
                count: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    IndexingController_seedIndexFs: {
        parameters: {
            query: {
                artists: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    IndexingController_seedIndexDemo: {
        parameters: {
            query: {
                username: string;
                scale: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": Record<string, unknown>;
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    MusicTrackController_getMusicTrack: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MusicTrackComputed"];
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    MusicTrackController_getTracks: {
        parameters: {
            query?: {
                metadata?: boolean;
                release?: boolean;
                artists?: boolean;
                libraries?: string[];
                playCount?: boolean;
                rating?: boolean;
                releasedSince?: string;
                favorites?: boolean;
                hot?: boolean;
                orderBy?: "createdAt" | "title" | "trackNumber" | "discNumber" | "duration" | "bitrate" | "playCount" | "rating" | "favoritedAt" | "hotPlays";
                take?: number;
                skip?: number;
                order?: "ASC" | "DESC";
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    MusicTrackController_streamMusicTrack: {
        parameters: {
            query?: {
                transcode?: boolean;
                bitrate?: number;
            };
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    LibraryController_createLibrary: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreateLibraryDto"];
            };
        };
        responses: {
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Library"];
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    LibraryController_getLibraries: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Library"][];
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    LibraryController_getLibrary: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Library"];
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    LibraryController_deleteLibrary: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    LibraryController_updateLibrary: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["UpdateLibraryBodyDto"];
            };
        };
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Library"];
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    MusicReleaseController_getMusicArtist: {
        parameters: {
            query?: {
                tracks?: boolean;
                genres?: boolean;
                artists?: boolean;
                thumbnails?: boolean;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MusicRelease"];
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    MusicReleaseController_getMusicReleases: {
        parameters: {
            query?: {
                genres?: boolean;
                tracks?: boolean;
                artists?: boolean;
                thumbnails?: boolean;
                metadata?: boolean;
                libraries?: string[];
                favorites?: boolean;
                orderBy?: "createdAt" | "title" | "favoritedAt";
                take?: number;
                skip?: number;
                order?: "ASC" | "DESC";
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    MusicReleaseController_getReleaseCoverBlob: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    MusicArtistController_getMusicArtist: {
        parameters: {
            query?: {
                releases?: boolean;
                tracks?: boolean;
                metadata?: boolean;
                summary?: boolean;
                playCount?: boolean;
                rating?: boolean;
            };
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": Record<string, unknown>;
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    MusicArtistController_getMusicArtists: {
        parameters: {
            query?: {
                tracks?: boolean;
                metadata?: boolean;
                releases?: boolean;
                libraries?: string[];
                orderBy?: "createdAt" | "updatedAt" | "name" | "sortName";
                take?: number;
                skip?: number;
                order?: "ASC" | "DESC";
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    RatingController_queryRatings: {
        parameters: {
            query?: {
                favorites?: boolean;
                type?: "music_track";
                sort?: "createdAt" | "rating";
                take?: number;
                skip?: number;
                order?: "ASC" | "DESC";
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    RatingController_setRating: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SetRatingDto"];
            };
        };
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Rating"];
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    RatingController_deleteRating: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                mediaType: string;
                mediaId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    MusicGenreController_getMusicArtist: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MusicGenre"];
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    PhotoController_getPhotos: {
        parameters: {
            query?: {
                metadata?: boolean;
                thumbnails?: boolean;
                photoAlbumEntries?: boolean;
                orderBy?: "createdAt" | "takenAt" | "modifiedAt" | "width" | "height" | "deviceMake" | "deviceModel" | "gpsLat" | "gpsLng" | "gpsAltitude";
                order?: "ASC" | "DESC";
                take?: number;
                skip?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Returns an array where the first item is an array of query results, and the second item is the total number of photos. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": unknown;
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    PhotoController_getPhotoCoordinates: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description Returns an array of `[id, photoId, latitude, longitude]` tuples, ordered by row ID. */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": unknown;
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    PhotoController_countPhotos: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": number;
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    PhotoController_getPhoto: {
        parameters: {
            query?: {
                file?: boolean;
                metadata?: boolean;
                thumbnails?: boolean;
                photoAlbumEntries?: boolean;
            };
            header?: never;
            path: {
                /** @description The photo to address, given as either its numeric row ID or its UUID photo ID. */
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Photo"];
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    PhotoController_updatePhoto: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description The photo to address, given as either its numeric row ID or its UUID photo ID. */
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["UpdatePhotoBodyDto"];
            };
        };
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Photo"];
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    PhotoController_getPhotoBlob: {
        parameters: {
            query?: {
                autoConvert?: boolean;
            };
            header?: never;
            path: {
                /** @description The photo to address, given as either its numeric row ID or its UUID photo ID. */
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    PhotoController_getReleaseCoverBlob: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description The photo to address, given as either its numeric row ID or its UUID photo ID. */
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    PhotoAlbumController_getPhotoAlbum: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description The photo album to address, given as either its numeric row ID or its UUID album ID. */
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PhotoAlbumComputed"];
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    PhotoAlbumController_deletePhotoAlbum: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description The photo album to address, given as either its numeric row ID or its UUID album ID. */
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    PhotoAlbumController_updatePhotoAlbum: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description The photo album to address, given as either its numeric row ID or its UUID album ID. */
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["UpdatePhotoAlbumBodyDto"];
            };
        };
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PhotoAlbum"];
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    PhotoAlbumController_getPhotoAlbums: {
        parameters: {
            query?: {
                metadata?: boolean;
                thumbnails?: boolean;
                orderBy?: "createdAt" | "modifiedAt" | "takenAt";
                take?: number;
                skip?: number;
                order?: "ASC" | "DESC";
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    PhotoAlbumController_countPhotoAlbums: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": number;
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    PhotoAlbumController_createPhotoAlbum: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreatePhotoAlbumDto"];
            };
        };
        responses: {
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PhotoAlbum"];
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    PhotoAlbumController_getPhotoAlbumEntries: {
        parameters: {
            query?: {
                joinPhoto?: boolean;
                joinPhotoAlbum?: boolean;
                featured?: boolean;
                orderBy?: "createdAt" | "modifiedAt";
                take?: number;
                skip?: number;
                order?: "ASC" | "DESC";
            };
            header?: never;
            path: {
                /** @description The photo album to address, given as either its numeric row ID or its UUID album ID. */
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    PhotoAlbumController_addPhotoAlbumEntries: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description The photo album to address, given as either its numeric row ID or its UUID album ID. */
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PhotoAlbumEntriesBodyDto"];
            };
        };
        responses: {
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": Record<string, unknown>;
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    PhotoAlbumController_removePhotoAlbumEntries: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description The photo album to address, given as either its numeric row ID or its UUID album ID. */
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["PhotoAlbumEntriesBodyDto"];
            };
        };
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": Record<string, unknown>;
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    PhotoAlbumController_setFeaturedPhoto: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description The photo album to address, given as either its numeric row ID or its UUID album ID. */
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SetFeaturedPhotoBodyDto"];
            };
        };
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PhotoAlbumEntry"];
                };
            };
            /** @description Possible reasons: Request validation failed, see response for details. */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    ThumbnailController_deleteThumbnailFileCache: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    JobController_createJob: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreateJobDto"];
            };
        };
        responses: {
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Job"];
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    JobController_getJobs: {
        parameters: {
            query: {
                take?: number;
                skip?: number;
                order?: "ASC" | "DESC";
                /** @description draft, preparing, in_queue, running, paused, canceled, completed, errored */
                status: string[];
                /** @description album_art_thumbnails, photo_variations, photo_thumbnails, generate_waveforms, cloud_backup, cloud_restore */
                type: string[];
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    JobController_getJob: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description The job to address, given as either its numeric row ID or its UUID job ID. */
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Job"];
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    JobController_updateJob: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                /** @description The job to address, given as either its numeric row ID or its UUID job ID. */
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["UpdateJobDto"];
            };
        };
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Job"];
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    JobController_getJobTasks: {
        parameters: {
            query?: {
                type?: "create_album_artwork_thumbnail" | "create_photo_thumbnail" | "heic_to_jpeg" | "generate_track_waveform" | "upload_file" | "restore_file";
                take?: number;
                skip?: number;
                order?: "ASC" | "DESC";
            };
            header?: never;
            path: {
                /** @description The job to address, given as either its numeric row ID or its UUID job ID. */
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    JobController_getJobTypes: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    WaveformController_getMusicTrackWaveform: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MusicTrackWaveform"];
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    BackupController_getBackupConfigs: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["BackupConfig"][];
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    BackupController_createBackupConfig: {
        parameters: {
            query?: never;
            header?: {
                CardinalTolkien?: string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreateBackupConfigDto"];
            };
        };
        responses: {
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": Record<string, unknown>;
                };
            };
            /** @description Possible reasons: Request validation failed, see response for details; The cloud account JWT header is missing; An encrypted backup was requested without a passphrase. */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities; The cloud account has no approved access to backups, and the request has been queued (code <code>service_access_required</code>). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description This server already has an encrypted backup, or the backup service refused the call (a suspended account, for example). */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    BackupController_getBackupConfig: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["BackupConfig"];
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    BackupController_deleteBackupConfig: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    BackupController_updateBackupConfig: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["UpdateBackupConfigDto"];
            };
        };
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["BackupConfig"];
                };
            };
            /** @description Possible reasons: Request validation failed, see response for details; The payload changes the storage class or the encryption choice; A time of day was set on an hourly schedule. */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    BackupController_resetBackup: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": Record<string, unknown>;
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities; The cloud account has no approved access to backups, and the request has been queued (code <code>service_access_required</code>). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The backup service refused to release the stored data (a suspended account, for example). */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    BackupController_getStatus: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": Record<string, unknown>;
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    BackupController_listSnapshots: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": Record<string, unknown>;
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    BackupController_triggerBackup: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Job"];
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description A run of this backup is already queued or in progress. */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    BackupController_triggerRestore: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["TriggerRestoreDto"];
            };
        };
        responses: {
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Job"];
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description A run of this backup is already queued or in progress. */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    MusicHistoryController_queryPlaybackHistory: {
        parameters: {
            query?: {
                sort?: "createdAt";
                take?: number;
                skip?: number;
                order?: "ASC" | "DESC";
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    MusicHistoryController_createPlaybackHistoryEntry: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreateMusicHistoryEntryDto"];
            };
        };
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["MusicHistory"];
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    NotificationController_queryNotifications: {
        parameters: {
            query?: {
                unreadOnly?: boolean;
                sort?: "createdAt" | "readAt";
                take?: number;
                skip?: number;
                order?: "ASC" | "DESC";
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    NotificationController_markAllRead: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    NotificationController_updateNotification: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                notificationId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["UpdateNotificationDto"];
            };
        };
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Notification"];
                };
            };
            /** @description Possible reasons: Request validation failed, see response for details. */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    InvitationController_getInvitation: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Invitation"];
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    InvitationController_deleteInvitation: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": boolean;
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    InvitationController_queryInvitations: {
        parameters: {
            query?: {
                isExpired?: boolean;
                sort?: "createdAt";
                take?: number;
                skip?: number;
                order?: "ASC" | "DESC";
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    InvitationController_createInvitation: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreateInvitationDto"];
            };
        };
        responses: {
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Invitation"];
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    PersonalAccessTokenController_listTokens: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities; The request used a personal access token, and this endpoint requires an interactive session. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    PersonalAccessTokenController_createToken: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreatePersonalAccessTokenDto"];
            };
        };
        responses: {
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: Request validation failed, see response for details; The expiry is not a valid ISO 8601 date. */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities; The request used a personal access token, and this endpoint requires an interactive session. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    PersonalAccessTokenController_revokeToken: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
                tokenId: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": boolean;
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities; The request used a personal access token, and this endpoint requires an interactive session. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    PlaybackQueueController_getPlaybackQueue: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PlaybackQueue"];
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    PlaybackQueueController_deletePlaybackQueue: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": boolean;
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    PlaybackQueueController_queryPlaybackQueues: {
        parameters: {
            query?: {
                type?: "static" | "dynamic";
                sort?: "createdAt";
                take?: number;
                skip?: number;
                order?: "ASC" | "DESC";
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    PlaybackQueueController_createPlaybackQueue: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["CreatePlaybackQueueDto"];
            };
        };
        responses: {
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PlaybackQueue"];
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    PlaybackQueueController_queryPlaybackQueueItems: {
        parameters: {
            query?: {
                currentQueueItemId?: string;
                leading?: number;
                trailing?: number;
                includeCurrentItemInReturn?: boolean;
                sort?: "createdAt";
                take?: number;
                skip?: number;
                order?: "ASC" | "DESC";
            };
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    PlaybackQueueController_movePlaybackQueueItem: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
                queueItemId: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["MovePlaybackQueueItemDto"];
            };
        };
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PlaybackQueueItem"][];
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    PlaybackQueueController_extend: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["ExtendPlaybackQueueDto"];
            };
        };
        responses: {
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PlaybackQueueItem"][];
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    PopularityController_getStats: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    RecommendationController_getArtistSpotlight: {
        parameters: {
            query?: {
                position?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": Record<string, unknown>;
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    RecommendationController_getReleaseSpotlight: {
        parameters: {
            query?: {
                position?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": Record<string, unknown>;
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    RecommendationController_getTrackSpotlight: {
        parameters: {
            query?: {
                position?: number;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": Record<string, unknown>;
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    TelemetryController_ingest: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["IngestTelemetryEventsDto"];
            };
        };
        responses: {
            /** @description The events were accepted for forwarding. */
            202: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    PortMapperController_getStatus: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PortMapperStatusResponse"];
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    PortMapperController_updateSettings: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["UpdatePortMapperSettingsDto"];
            };
        };
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["PortMapperStatusResponse"];
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    ConnectSDKController_enable: {
        parameters: {
            query?: never;
            header?: {
                CardinalTolkien?: string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ConnectStatusResponse"];
                };
            };
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ConnectStatusResponse"];
                };
            };
            /** @description Possible reasons: Request validation failed, see response for details; The cloud account JWT header is missing. */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities; The cloud account has no approved access to Remote Access, and the request has been queued (code <code>service_access_required</code>). */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description The cloud IDP refused: every server slot on the cloud account is occupied. */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    ConnectSDKController_disable: {
        parameters: {
            query?: never;
            header?: {
                CardinalTolkien?: string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ConnectStatusResponse"];
                };
            };
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ConnectStatusResponse"];
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    ConnectSDKController_status: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ConnectStatusResponse"];
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    ConnectSDKController_vanityAvailability: {
        parameters: {
            query: {
                /** @description The vanity label, without any domain suffix. */
                name: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["VanityAvailabilityResponse"];
                };
            };
            /** @description Possible reasons: Request validation failed, see response for details; Remote Access is not enabled on this server, or it holds no cloud credential. */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    ConnectSDKController_vanity: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["VanityStatusResponse"];
                };
            };
            /** @description Possible reasons: Request validation failed, see response for details; Remote Access is not enabled on this server, or it holds no cloud credential. */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    ConnectSDKController_setVanity: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["SetVanityNameDto"];
            };
        };
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["VanityStatusResponse"];
                };
            };
            /** @description Possible reasons: Request validation failed, see response for details; Remote Access is not enabled on this server, or it holds no cloud credential. */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    ConnectSDKController_releaseVanity: {
        parameters: {
            query: {
                /** @description The vanity label, without any domain suffix. */
                name: string;
            };
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["VanityStatusResponse"];
                };
            };
            /** @description Possible reasons: Request validation failed, see response for details; Remote Access is not enabled on this server, or it holds no cloud credential. */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    CorsController_getCorsOrigins: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CorsOrigin"][];
                };
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    CorsController_addCorsOrigin: {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["AddCorsOriginDto"];
            };
        };
        responses: {
            201: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["CorsOrigin"];
                };
            };
            /** @description Possible reasons: Request validation failed, see response for details; The origin is not a well-formed http(s) URL. */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    CorsController_deleteCorsOrigin: {
        parameters: {
            query?: never;
            header?: never;
            path: {
                id: string;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The authorization token is invalid. */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Possible reasons: The user does not have sufficent capabilities. */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
}
