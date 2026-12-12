# Phase 5E.3B residual database least-privilege assessment

**Assessment only; no corrective migration implemented.** The repository remains at 29 migrations and 161 passing regression cases. Supabase support ticket **SU-591012** remains pending and is not provider confirmation. Hosted migration and production readiness remain **NOT READY**.

## Checkpoint and backup

- Worktree: `C:\Users\Sahil\.codex\worktrees\phase-5-authentication-security\OCAIS-V2`
- Branch: `codex/phase-5-authentication-security`
- HEAD: `fea1b7b5492ce2f08b90ba973cbcd007c5033c01`
- Accepted CI: `49004596449`, all six jobs successful
- Draft PR: #3

Tracked source backup:

```text
D:\OCAIS-Backups\PHASE-5E-3B-fea1b7b-20261212-232358
OCAIS-V2-fea1b7b-source.zip
SHA-256 0512A27F04979FC0E8F2CFD1F911F099953D5B1FF137346CDA1BCC5A8FBCACCD
```

## Confirmed findings

Evidence came from the isolated stage-29 hosted-like catalog, not hosted Supabase.

| Scope | Finding |
| --- | --- |
| 26 tables | All owned by `postgres`; all have RLS enabled. |
| `service_role` | Non-login, BYPASSRLS. Holds direct `TRUNCATE` on 21 tables; direct `REFERENCES`, `TRIGGER` and `MAINTAIN` on all 26. |
| `anon` / `authenticated` | Zero residual `TRUNCATE`, `REFERENCES`, `TRIGGER` or `MAINTAIN` on the 26. |
| Default ACL | `postgres` in `public` grants `Dxtm` (`TRUNCATE`, `REFERENCES`, `TRIGGER`, `MAINTAIN`) to `anon`, `authenticated` and `service_role` for future tables. |
| Schema exposure | `public` is usable by `anon`, `authenticated`, `service_role` and `authenticator`. `ocais_private` has USAGE only for `authenticated` and owner `postgres`; it is not published to REST/GraphQL. |
| Caller evidence | No application caller uses `TRUNCATE` or `MAINTAIN`. `REFERENCES` and `TRIGGER` are DDL/owner operations, not runtime application permissions. |

Exact object-level evidence is in the [residual privilege matrix](./V2_RESIDUAL_DATABASE_PRIVILEGE_MATRIX.md).

## Five PUBLIC routines

| Routine | Effective current boundary | Actual caller | Assessment |
| --- | --- | --- | --- |
| `current_user_role()` | `PUBLIC`, `anon`, `authenticated`, `service_role` execute; fixed empty path; SECURITY DEFINER | Current authenticated RLS policies | PUBLIC is broader than needed. Retain `authenticated`. |
| `current_user_hospital_id()` | Same | Current hospital RLS policy plus service-only invoker RPC `transition_appointment_state()` | PUBLIC is excessive. Retain `authenticated` and `service_role`; definer routines use owner rights. |
| `current_user_staff_id()` | Same | One current staff-scope RLS policy | PUBLIC is excessive. Retain `authenticated`. |
| `current_user_subject_id()` | Same | No final policy or routine caller found at stage 29 | Revoke all runtime execution; owner rights remain. |
| `update_updated_at_column()` | PUBLIC execute; SECURITY INVOKER; fixed empty path | Twelve table triggers only | No direct caller. Trigger invocation does not require PUBLIC application execution. Revoke PUBLIC. |

No table or schema privilege is required merely because these helper functions exist.

## Required versus excessive

- Required: the existing service DML that active server code still uses, scoped RPC execution, `authenticated` execution of the four RLS helper functions only where current policies require them, and owner rights for triggers/definer code.
- Excessive: all `TRUNCATE`/`REFERENCES`/`TRIGGER`/`MAINTAIN` from `service_role` on the 26; the same public default for future tables; PUBLIC execution of all five helpers.
- Not changed here: service DML on auth/session/rate/recovery-related tables, client column projections, RLS policies, `authenticator` role membership, and provider-managed `supabase_admin` defaults.

## Recommended correction

The [corrective proposal](./V2_RESIDUAL_ACL_CORRECTIVE_PROPOSAL.md) recommends one additive migration after owner approval:

1. Revoke the four non-DML privileges from `service_role` on the 21 tables that have them.
2. Revoke `REFERENCES`, `TRIGGER` and `MAINTAIN` from `service_role` on the remaining five.
3. Replace the broad `postgres/public` default ACL for future tables with no anonymous/client/service non-DML inheritance.
4. Revoke PUBLIC execution on the five legacy routines and grant only the proven callers.
5. Prove RLS, trigger updates, signed Auth, direct-table denials and existing DML callers before hosted consideration.

## Verification and limits

Completed:

- Exact HEAD, branch, clean-worktree and accepted-CI verification.
- Source archive creation and SHA-256 verification.
- Stage-29 aggregate/direct service privilege masks.
- Client residual count: zero for both `anon` and `authenticated`.
- Table owner/RLS, schema ACL, default ACL, role inheritance and routine ACL review.
- Exact 26-table/5-routine caller review and proposed regression matrix.

Not executed:

- Migration 30 or any local corrective DDL.
- Hosted catalog, default-ACL, executor or Data API recheck.
- backup/restore, deployment, messages or production verification.
- Provider confirmation, including SU-591012.

Hosted migration remains blocked by B06, provider evidence, backup/restore gates and separate owner authorization.
