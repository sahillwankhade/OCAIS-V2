# V2 Database Migration and Operations Guide

## Local development

Use Docker and Supabase CLI 3.5.0. Start the development stack with `supabase start`. In a confirmed disposable local stack, `supabase db reset --yes` reapplies the migrations and local test fixtures. The API listens on port 54321 and PostgreSQL on port 54322 by default.

Run `pnpm db:generate` at the repository root to refresh `packages/database/src/generated/types.ts`. Run both database integration files from `packages/database` with `pnpm vitest run tests/database.test.ts tests/database-security.test.ts`.

## Hosted migration history

- Project: `ocais-v2-dev`, ref `oontjgfpbxsovktrrplg`, region `ap-south-1`.
- Hosted migration history matches all 12 implementation migrations through `20261209061051`, with zero pending migrations. No hosted seed data has been uploaded.
- The operator reported a successful hosted preview using Supabase CLI 3.5.0. Hosted credentials belong in the operator's authenticated session outside ordinary repository CI.

Use this explicit target for the preview after authenticating the CLI.

```powershell
supabase db push --remote=oontjgfpbxsovktrrplg --dry-run --skip-vault
```

The 12 versions confirmed in hosted migration history are:

```text
20261208101051  20261208101350  20261208102222
20261208150942  20261208151129  20261208151319
20261208151608  20261208154140  20261208154141
20261208154142  20261208205612  20261209061051
```

## Backup and recovery evidence

The operator confirmed backup creation, successful isolated restoration and matching recovery inventory before the initial hosted push. Recovery uses disposable infrastructure and strict SQL error handling. [Supabase backup documentation](https://supabase.com/docs/guides/platform/backups)

The operator created a fresh backup immediately before applying the search-path migration. The listed checksums and successful restore test apply to the initial backup against the pre-migration baseline. There is no separate restore result recorded for the fresh backup.

### Recovery evidence on 9 December 2026 (IST)

The three logical dump files exist in the operator's backup directory outside the repository. Their byte counts match the supplied manifest.

| File | Bytes | SHA-256 |
|---|---:|---|
| `roles.sql` | 297 | `25873CEC56A2CC6514E204F420231777F85C03DA818CAA7090CDCDFA89776ECD` |
| `schema.sql` | 1879 | `869E1F481C8E890CC4212E19FEAE7FA53C90735A8B1DDF7460959417B2E4884A` |
| `data.sql` | 11423 | `5AA09E16BF67F939F1769F35801E8292084D40B902FC82D73696A649140F2809` |

Structure-only inspection found three role alterations, four extension declarations, and zero table creation statements. The data file contains 35 terminated COPY blocks for managed Auth and Storage tables with zero rows. Dump contents and role settings were kept private.

The pre-migration source baseline had PostgreSQL 17.12, zero application relations and no migration history table. It included `anon`, `authenticated`, `authenticator`, `postgres`, and `service_role`, along with `pg_stat_statements` 1.11, `pgcrypto` 1.3, `supabase_vault` 0.3.2 and `uuid-ossp` 1.1. Auth users, Storage buckets and Storage objects each counted zero. The operator confirmed that the isolated restore matched the inventory. The original backups were preserved.

With Docker engine access, restore into a separately named, disposable Supabase-compatible PostgreSQL 17 instance. Follow the official sequence with `psql --single-transaction --set ON_ERROR_STOP=1`, loading roles, schema, then setting `session_replication_role = replica` before loading data. Compare the restored catalog and counts to the source baseline before removing the disposable instance. [Supabase CLI restore procedure](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore)

## Hosted verification

Hosted verification confirmed all 20 application tables have RLS enabled, all 20 application functions have fixed search paths, and all 14 restricted server RPCs have the expected execution grants. Security advisors report zero errors or warnings and one informational finding for the policy-free, restricted `public.auth_attempts` table.
