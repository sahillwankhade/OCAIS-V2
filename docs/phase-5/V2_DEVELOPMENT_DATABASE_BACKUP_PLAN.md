# Development database backup plan — Phase 5E.3

**Status: design prepared; execution not authorized.** This plan covers the owner-approved development project only. It is not a production disaster-recovery procedure and does not claim that a source archive, hosted physical-backup listing or logical dump is a complete application restoration.

## Scope and evidence

Target: `ocais-v2-dev` (`oontjgfpbxsovktrrplg`), OCAIS, `ap-south-1`, PostgreSQL 17.12, currently at 12 migrations. The pre-migration backup scope is the current hosted database plus separately protected provider-managed Auth, Storage and encryption-key material. A post-migration backup must capture the exact then-current ledger and application schema.

Every execution record must include:

- owner approval ID, named executor and independent approver;
- source project ref, environment classification, region and primary-branch reference;
- UTC start/end time, Supabase CLI/PostgreSQL tool versions and connection route type;
- exact Git commit, 28-file repository ledger, hosted 12-version ledger and the 16 pending versions;
- database and object inventory manifests with sizes and SHA-256 values;
- Auth/Storage/provider exclusions, provider confirmation references and retention classification;
- encryption recipient/version/key-custodian references without key values;
- dump exit statuses, redacted error records and independent restore-test status.

## Artifact set

Create a unique, access-controlled directory outside the Git worktree. Do not place credentials or dumps in the repository.

| Artifact | Required content | Status boundary |
| --- | --- | --- |
| `roles.sql` | Cluster roles and memberships from the supported `--role-only` dump. Review platform-role noise and login-role password omissions. | Official CLI route; must be reviewed for `supabase_admin`/`cli_login_postgres` restore pitfalls. |
| `schema.sql` | Application/custom schema definitions, extensions, functions, triggers, policies, owners, grants and default privileges emitted by the supported logical dump. | Default CLI dump deliberately excludes platform-managed schemas. |
| `data.sql` | Application data using COPY, with provider-incompatible tables excluded only after confirmation. | Default CLI dump excludes managed Auth, Storage, Vault and other platform schemas. |
| `history_schema.sql` / `history_data.sql` | `supabase_migrations` schema and records. | Required separately; do not infer history from filenames. |
| Native Auth export | Identities, primary-key identities, nonsecret lifecycle state and MFA-factor records/factor metadata via an owner/provider-approved method. | Official logical migration guide does not establish direct managed-schema restore; provider confirmation required. |
| Auth/session exclusion manifest | Explicit list of sessions, refresh tokens, one-time tokens, flow/challenge state and any other transient artifacts not restored as live authority. | Never restore stale sessions as trusted access. |
| Storage inventory + objects | Bucket inventory, object paths, metadata, content types, sizes, per-object SHA-256 and downloaded object bytes obtained through the Storage API. | Database metadata is not object bytes; SQL-only storage edits are prohibited by provider guidance. |
| Encryption-key references | References to backup-encryption and provider root-key custody/version metadata, never the key itself. | Root-key copy/restoration requires separate owner and provider approval. |
| Manifest/signature | Sorted inventory, byte sizes, SHA-256, source identity, cut-off timestamp, tool versions, signer identity and independent verification record. | Independent signature/digest evidence is stronger than a self-generated checksum. |

## Supported logical database workflow to evaluate

The official [CLI migration workflow](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore) lists role, schema and COPY-data dumps and documents migration-history preservation separately. An eventual authorized run should use a secret source supplied through protected runtime injection, never command-line output:

```powershell
supabase db dump --remote=$OCAIS_5E3_SOURCE_URL --role-only --file roles.sql
supabase db dump --remote=$OCAIS_5E3_SOURCE_URL --file schema.sql
supabase db dump --remote=$OCAIS_5E3_SOURCE_URL --data-only --use-copy `
  --exclude storage.buckets_vectors --exclude storage.vector_indexes --file data.sql
supabase db dump --remote=$OCAIS_5E3_SOURCE_URL --schema supabase_migrations --file history_schema.sql
supabase db dump --remote=$OCAIS_5E3_SOURCE_URL --schema supabase_migrations --data-only --use-copy --file history_data.sql
```

These commands are **not approved for execution in 5E.3** and are not yet a complete backup. Before execution, owner/provider review must confirm the installed CLI's effective include/exclude lists, custom Auth triggers, Storage metadata, extension state, Vault/root-key needs and whether the exact direct/session-pooler route is permitted. Do not use `--dry-run` as proof of connection authorization.

## Native Auth handling

Documented facts:

- Supabase documents primary-key references to `auth.users` and profile creation/signup triggers.
- Deleting a native user cascades to sessions and refresh tokens but does not invalidate already-issued JWTs before expiry.
- The logical migration guide identifies Storage objects/settings and Auth settings as needing separate restoration, and documents managed-schema customization limits.
- The current application depends locally on native identities, sessions, refresh state, MFA behavior, reserved-user metadata and custom guards.

Unverified claims:

- The logical dump does not by itself prove a supported, complete managed Auth backup or restoration contract.
- A raw copy of `auth.sessions`/`auth.refresh_tokens` is not valid restoration authority.
- A restored factor row is not proof that the factor remains usable under a new project/root key/provider state.

Required future procedure: obtain provider confirmation from question 7 in the [provider questions](./V2_SUPABASE_PROVIDER_COMPATIBILITY_QUESTIONS.md), use the supported clone/branch/backup route where available, or capture only provider-approved identity/factor exports. Keep session/refresh/one-time artifacts out of the restore-as-live set. Never mint a replacement identity or manually fabricate credentials.

## Provider root key and application encryption domains

The official backup guide states that backup files do not contain the project encryption root key and that Vault/encrypted database data cannot be decrypted on a fresh project until the key is supplied through the approved process. Separately, OCAIS TOTP/provider-token ciphertext depends on application key domains; database backup ciphertext does not contain those application keys.

Before execution:

1. inventory which hosted rows depend on the Supabase root key and which depend on OCAIS application keys;
2. choose separately protected custodians for backup encryption, provider root key and application envelope keys;
3. require dual approval and split handling where one person cannot both extract and release recovery material;
4. test wrong-key failure, non-disclosure and rotated/fallback application-key recovery in an isolated synthetic environment;
5. retain no key in source, dumps, shell history, logs, issue comments or the accessible restored target.

No production key custodian, manager or schedule is chosen here.

## Storage handling

The database stores bucket/object metadata; object bytes live in a separate provider. Treat `storage` records as provider-managed and read-only. Use the Storage API rather than SQL to copy bytes and metadata:

1. inventory authorized buckets through the Storage API;
2. record bucket visibility, policies and object owner references without signed URLs;
3. enumerate objects recursively in bounded pages, recording path, size, content type, object version and SHA-256;
4. download into an encrypted staging area, verifying per-object hash and expected count;
5. package object bytes separately from database metadata;
6. verify a sample and then the complete manifest independently;
7. never place clinical or evidence data in ordinary development backup folders without the eventual approved evidence/backup classification.

Actual retention, evidence-store choice and custody remain owner decisions.

## Encryption, integrity and off-site protection

The final cryptographic product is not selected. A future approved design must require authenticated encryption for backup confidentiality and integrity, a separately protected recipient/private key, key-version recording, minimum-access release and an independent copy outside the project failure domain.

Recommended sequence:

1. complete dumps/object export into an isolated ephemeral staging directory;
2. hash every artifact and write a canonical manifest;
3. validate counts and hashes before encryption;
4. encrypt the archive with the approved mechanism and authenticated data binding source ref, cut-off and schema stage;
5. generate a second SHA-256 and independent detached signature/attestation;
6. copy to protected off-site storage under the approved retention and access policy;
7. download a fresh copy and verify archive hash, signature, manifest, file count and decryptability with the recovery custodian;
8. record evidence without printing secrets.

## Verification after backup

No backup is accepted until an independent verifier confirms:

- source ref/location and read-only or documented export role;
- before/after ledger unchanged at the captured stage;
- database roles, schemas, application tables, functions, triggers, policies, owners, grants, default privileges and migration history present in dump inventories;
- expected non-content counts/constraints and synthetic checks without exposing production records;
- native Auth export coverage matches the provider-approved list and exclusions;
- Storage bucket/object count, path and hashes match the Storage API inventory;
- root/application key references are present in custody records without values;
- decrypted archive manifest matches all stored bytes;
- a separate isolated restoration test is scheduled or completed under the [restore plan](./V2_ISOLATED_HOSTED_RESTORE_PLAN.md).

## Current readiness

- Logical database preparation: **DESIGN COMPLETE; NO ARTIFACT CREATED**.
- Native Auth complete backup: **UNVERIFIED / PROVIDER CONFIRMATION REQUIRED**.
- Storage object backup: **PROCEDURE DESIGNED; NOT EXECUTED**.
- Encryption/custody selection: **OWNER DECISION REQUIRED**.
- Independent integrity verification: **PROCEDURE DESIGNED; NOT EXECUTED**.
- Tested restoration: **BLOCKED** by B03/B04 and absence of artifacts.

This plan does not waive the owner's requirement for production disaster recovery before commercial launch.
