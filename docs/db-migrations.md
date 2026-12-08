# Database Migrations (Media Server)

Cardinal Media Server's database schema is owned by migrations. TypeORM's `synchronize` is off: changing an entity changes nothing in a database until a migration says so.

Every migration ships twice, once per database, under the same name:

```
servers/media/src/migrations/sqlite/<timestamp>-<Name>.ts
servers/media/src/migrations/postgres/<timestamp>-<Name>.ts
```

Each folder's `index.ts` lists its migrations. The tooling writes those index files, so don't edit them by hand. They exist because the packaged binary can't glob its own sources.

## What happens at boot

`createDataSource` (`servers/media/src/modules/database/data-source-factory.ts`) prepares the schema before any module can query it:

| Database | What runs |
|---|---|
| Empty | Every migration, which builds the schema from nothing. |
| Has a `migrations` table | The pending migrations, each in its own transaction. On SQLite the database is first copied to `migration-backups/` next to the database file, and the 3 newest copies are kept. |
| Has tables but no `migrations` table | The cross-over, explained below. |

A failing migration rolls back, logs `ERR_CHS_0019` with the backup path, and stops the boot. The server never starts on a half-migrated schema. The help-web guide `guides/cardinal-media-server/database-upgrades.md` is the self-hoster's side of this.

### The cross-over from synchronize

Databases created before migrations existed get one final `synchronize()`. That is the same thing every boot did back then, so it brings a database from any older release up to the current entities. Then every shipped migration is recorded as applied without running.

This imposes one rule for as long as the cross-over exists: **a crossed-over database never runs the migrations that already shipped**. A schema-only migration is fine, because the final sync already produced the same schema. A migration that transforms data (backfills a column, rewrites values) must also get an idempotent equivalent in the cross-over. The final sync leaves the new column empty, and nothing else will fill it.

The cross-over, `runPreSynchronizeFixups`, and `rbac-startup.service.ts` all retire together, once we stop supporting upgrades straight from sync-era releases.

## Changing the schema

1. Edit the entity. A new entity also goes into `ENTITIES` (`servers/media/src/modules/database/entities.ts`), and a unit test fails if one is missing.
2. Make sure the dev Postgres is running (`compose/databases`). Generating needs both databases.
3. Generate the pair:

   ```bash
   pnpm --filter @cardinalapps/media-server db:migration generate AddTrackLyrics
   ```

   This builds a scratch SQLite file and a scratch Postgres database, applies the existing migrations to each, diffs them against the entities, and writes both migrations with the same timestamp. Your own dev database is never touched.

4. Read both files. SQLite can't alter most things in place, so its migration often rebuilds a table (`temporary_<table>`, copy the rows, drop, rename). That's normal. Look for anything destructive you didn't intend, like a dropped column.
5. Commit the entity, both migrations, and both regenerated `index.ts` files together.

For a hand-written migration (data changes, or SQL that TypeORM can't generate), `db:migration create <Name>` writes an empty pair to fill in.

### Rules

- **Never edit a migration that has shipped in a release.** Fix forward with a new one. Self-hosted databases have already recorded the old one as applied and will never run it again.
- Migrations use raw SQL through the `QueryRunner` only. Never import entities, services, or enums into them: a migration has to keep producing the same SQL after the app code changes.
- Indexes, including partial ones, are declared on the entity (`@Index('name', [...], { where: ACTIVE_ROWS })`). Never create schema objects at boot with raw SQL: the generator doesn't know about them, so the next generated migration would drop them.
- The two trees must stay in lockstep. If a change only affects one database, the other one still gets the migration, with an empty body.
- Downgrades aren't supported. `down()` exists so you can iterate locally (below), not so self-hosters can roll back. Rolling back means restoring a backup.

### Iterating on a migration you haven't shipped

Your dev database runs the new migration as soon as the dev server restarts. To change it:

```bash
pnpm --filter @cardinalapps/media-server db:migration revert   # undo it on your dev database
# delete both files, adjust the entity, generate again
```

`db:migration show` lists which migrations your dev database has applied. Both `show` and `revert` act on the database your `.env` configures.

## Tests

| Command | What it proves |
|---|---|
| `db:migration check` | The migrations build exactly what the entities describe, on both databases. Run it before you commit. |
| `test:unit` | The SQLite and Postgres trees list the same migrations, and `ENTITIES` has every entity. |
| `test:integration` | Every boot path on SQLite (`tests/integration/database/migrations.spec.ts`): fresh, cross-over, failure and rollback, revert. Every other integration spec also boots through the migrations. |
| `test:migrations:postgres` | The same migrations spec against Postgres. CI runs it in its own job, and locally it uses the Postgres your `.env` points at. |

When a change has to survive an upgrade with data in the tables (a new `NOT NULL` column, a new unique index), add an upgrade spec that seeds rows first and then boots. `tests/integration/database/photo-index-upgrade.spec.ts` is the pattern.
