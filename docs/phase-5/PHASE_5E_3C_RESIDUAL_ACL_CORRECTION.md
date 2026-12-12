# Phase 5E.3C residual ACL correction

**Local implementation complete. Hosted application remains blocked.**

## Implemented

Migration 30 removes `TRUNCATE`, `REFERENCES`, `TRIGGER` and `MAINTAIN` from
`service_role` on the 21 tables that had all four privileges. It removes
`REFERENCES`, `TRIGGER` and `MAINTAIN` on the remaining five tables. Existing
DML, column grants, RLS policies, owners and triggers are unchanged.

The `postgres/public` future-table default no longer grants those four
non-DML privileges to `anon`, `authenticated` or `service_role`. Both ordinary
and hosted-like profiles retain their pre-existing DML defaults.

The five legacy routines now have these effective caller boundaries:

| Routine                      | Runtime callers                 |
| ---------------------------- | ------------------------------- |
| `current_user_role()`        | `authenticated`                 |
| `current_user_hospital_id()` | `authenticated`, `service_role` |
| `current_user_staff_id()`    | `authenticated`                 |
| `current_user_subject_id()`  | none                            |
| `update_updated_at_column()` | trigger execution only          |

PUBLIC and unintended direct role grants were revoked. The owner retains
inherent execution rights.

## Verification

- Source archive SHA-256 matches the Phase 5E.3B record.
- Fresh migration 1–30 applies successfully.
- Populated stage-29 hosted-like forward rehearsal applies migration 30 and
  preserves patient, appointment and staff rows.
- Four focused ACL regressions cover all 26 tables, future defaults, five
  routines and trigger execution.
- The focused suite passes in both ordinary and hosted-like profiles.
- Existing database, authentication, RPC and portal cases are retained in the
  unchanged six CI gates.
- Generated types are checked for exact parity.

## Remaining blockers

B01–B10 remain open. Hosted database application still requires provider
evidence for SU-591012, backup/restore readiness, hosted security review and
separate owner authorization. This local correction does not authorize a
hosted change, deployment, merge or Phase 6 implementation.
