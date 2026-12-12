# Hosted Auth and Data API configuration — Phase 5E.2

**PARTIALLY VERIFIED.** The project's identity, catalog permissions and publication membership were rechecked. Actual Auth settings and the live Data API schema allowlist have not been verified. These are different evidence layers; none of the metadata checks exercised protected hosted runtime access.

## Read-only boundary

- The Supabase connector returned `ocais-v2-dev` / `oontjgfpbxsovktrrplg`, OCAIS, Free, `ap-south-1`, `ACTIVE_HEALTHY`, managed database image `17.12.0.002` (GA). The owner designates this exact project as development. The [pinned CLI renderer](https://github.com/supabase/cli/blob/v3.5.0/apps/cli/src/command-internal/target/target-identity.ts) describes a primary project/default branch as “production”; that branch label does not redefine the owner's environment classification. No preview branch, new link or other project was accessed.
- The explicit-project [read-only database route](https://supabase.com/docs/reference/api/v1-read-only-query) reported current and session role `supabase_read_only_user`, `transaction_read_only=on`, and server statement timeout `2min`. The ledger still contains the same 12 versions through `20261209061051`. Phase 5E.1's source-vector verification is inherited, not repeated here. Security Advisor again returned one informational `rls_enabled_no_policy` and no warnings or errors. Only named catalog fields, migration version/name and nonsecret role flags were queried; no row contents from application or native Auth tables.
- The [Auth configuration endpoint](https://supabase.com/docs/reference/api/v1-get-auth-service-config) is a configuration response, not a field-selected nonsecret export. No unrestricted Auth configuration was retrieved. The connected tools did not provide an approved field-restricted route or a connected call to the [read-only PostgREST configuration endpoint](https://supabase.com/docs/reference/api/v1-get-postgrest-service-config). No stronger credentials were used to compensate, and the prior unauthenticated 401 probes were not repeated. A redacted owner snapshot was requested; without it the fields below remain unverified.

## Auth

| Requested fields | Evidence and limit |
| --- | --- |
| Phone availability, signup, autoconfirm | Hosted values not verified. Local GoTrue accepted the isolated test settings; the preset OTPs and local signup do not establish a managed phone flow. |
| OTP expiry/resend, JWT lifetime, Auth rate limits | Hosted values not verified. Application limits and absolute/idle clocks are separate code contracts. Test OTP entries are not evidence of production consumption, reuse, expiry or delivery. |
| Session time-boxing/idle timeout, refresh rotation and reuse interval | Hosted values not verified. The [session contract](https://supabase.com/docs/guides/auth/sessions) documents refresh rotation and exceptions; it does not disclose this project's settings. Ordinary local native refresh and the application's additional session checks are tested separately. |
| Native MFA, hook availability/enablement | Provider [MFA](https://supabase.com/docs/guides/auth/auth-mfa) and [Send SMS Hook](https://supabase.com/docs/guides/auth/auth-hooks/send-sms-hook) are documented capabilities; project enablement and accepted methods are unverified. No delivery or hook write occurred. |
| Redirects, allowed origins and signing | Actual hosted origins, redirects, issuer, current signing algorithm and rotation configuration unverified. [5E.1](./V2_MANAGED_AUTH_COMPATIBILITY_PREFLIGHT.md#nonsecret-observations-and-gaps) recorded a published ES256 verification key; that advertisement is not proof of an active token signing configuration. |

## Data API and publication

| Layer | Observation |
| --- | --- |
| Database grants and namespace | Reconfirmed object and owner ACL defaults, schema ACLs, role membership and effective permissions. A PostgreSQL USAGE grant does not configure an API schema, and RLS does not revoke table-level privileges. See the [least-privilege assessment](./V2_DATABASE_LEAST_PRIVILEGE_ASSESSMENT.md). |
| Actual configured schemas/search path | The allowlisted database/role settings query returned no explicit `pgrst.db_schemas` or `pgrst.db_extra_search_path` for the scoped identities. That does **not** disclose service-side configuration. Actual `public` and `graphql_public` exposure, additional search path, and private/`auth` exclusion are unverified. |
| Storage and GraphQL | `storage.buckets` and `storage.objects` are provider-owned with RLS in the catalog. No bucket records, visibility, object access, signed URLs or GraphQL requests were examined. Confirm hosted REST and GraphQL exposure separately. |
| Realtime | `supabase_realtime` is not an all-tables publication and has no member in the checked application, Auth/Storage or GraphQL namespaces. Local protected transport tests and this metadata do not certify the hosted ingress. |
| Local profile | The checked-in [local config](../../supabase/config.jsonc) specifies `public, graphql_public` and extra search path `public, extensions`. The real local PostgREST/Gateway was used only on loopback. Neither those settings nor the documented [new-table exposure change](https://supabase.com/changelog/45329-breaking-change-tables-not-exposed-to-data-and-graphql-api-automatically) establish the live hosted allowlist or existing grants. |

Required evidence: owner-provided redacted values for the listed fields or an approved field-selected read-only mechanism. Exclude keys, tokens, hooks' secrets, user data and private/credential-bearing URLs. Separately authorize genuine signed hosted negative and positive tests after ACL, provider and backup gates. Do not run such tests in 5E.2. Supabase remains the sole ordinary OTP issuer/verifier, MSG91 WhatsApp-first with explicit SMS fallback and shared budget; the independent Widget provides replacement-contact possession, not identity or a session.
