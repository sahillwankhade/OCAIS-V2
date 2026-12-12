# Residual database privilege matrix — Phase 5E.3B

**Stage-29 hosted-like evidence.** All objects below are owned by `postgres`, have RLS enabled, and currently grant no non-DML residual privileges to `anon` or `authenticated`. The purpose of this matrix is to isolate direct `service_role` excess. DML shown is retained for separate caller review and is not authorized for removal in this batch.

| Object | Residual to `service_role` | Current service DML | Current application evidence | Disposition |
| --- | --- | --- | --- | --- |
| `app_sessions` | TRUNCATE, REFERENCES, TRIGGER, MAINTAIN | SELECT, INSERT, DELETE | Portal/session store | Remove non-DML |
| `appointments` | TRUNCATE, REFERENCES, TRIGGER, MAINTAIN | — | RPC/RLS only | Remove all residual |
| `audit_logs` | TRUNCATE, REFERENCES, TRIGGER, MAINTAIN | — | Fixed audit RPC only | Remove all residual |
| `auth_attempts` | TRUNCATE, REFERENCES, TRIGGER, MAINTAIN | SELECT, INSERT, UPDATE, DELETE | Rate-limit flows | Remove non-DML |
| `auth_challenges` | REFERENCES, TRIGGER, MAINTAIN | SELECT, DELETE, narrow INSERT columns | MFA/enrollment flows | Remove all residual |
| `auth_factors` | REFERENCES, TRIGGER, MAINTAIN | SELECT, INSERT, UPDATE, DELETE | MFA/key lifecycle | Remove all residual |
| `auth_operator_invitations` | REFERENCES, TRIGGER, MAINTAIN | SELECT, DELETE | Recovery/operator flows | Remove all residual |
| `auth_patient_pending` | TRUNCATE, REFERENCES, TRIGGER, MAINTAIN | SELECT, INSERT, UPDATE, DELETE | Patient onboarding | Remove non-DML |
| `auth_provider_state` | TRUNCATE, REFERENCES, TRIGGER, MAINTAIN | SELECT, INSERT, UPDATE | Encrypted provider state | Remove non-DML |
| `clinic_holidays` | TRUNCATE, REFERENCES, TRIGGER, MAINTAIN | — | RPC/RLS only | Remove all residual |
| `digital_forms` | TRUNCATE, REFERENCES, TRIGGER, MAINTAIN | — | RPC/RLS only | Remove all residual |
| `doctor_schedules` | TRUNCATE, REFERENCES, TRIGGER, MAINTAIN | — | RPC/RLS only | Remove all residual |
| `doctors` | TRUNCATE, REFERENCES, TRIGGER, MAINTAIN | — | RPC/RLS only | Remove all residual |
| `family_members` | TRUNCATE, REFERENCES, TRIGGER, MAINTAIN | — | Patient projections | Remove all residual |
| `hospital_devices` | TRUNCATE, REFERENCES, TRIGGER, MAINTAIN | — | Scoped station RPCs | Remove all residual |
| `hospitals` | TRUNCATE, REFERENCES, TRIGGER, MAINTAIN | — | Client projections/RPCs | Remove all residual |
| `notification_deliveries` | TRUNCATE, REFERENCES, TRIGGER, MAINTAIN | — | Future worker boundary | Remove all residual |
| `notifications` | TRUNCATE, REFERENCES, TRIGGER, MAINTAIN | — | RPC/RLS only | Remove all residual |
| `patients` | TRUNCATE, REFERENCES, TRIGGER, MAINTAIN | — | Fixed profile-existence RPC | Remove all residual |
| `payments` | TRUNCATE, REFERENCES, TRIGGER, MAINTAIN | — | Client projections/RPCs | Remove all residual |
| `platform_operators` | REFERENCES, TRIGGER, MAINTAIN | SELECT | Admin login | Remove all residual |
| `prescriptions` | TRUNCATE, REFERENCES, TRIGGER, MAINTAIN | — | RPC/RLS only | Remove all residual |
| `qr_nonces` | TRUNCATE, REFERENCES, TRIGGER, MAINTAIN | SELECT, INSERT, UPDATE, DELETE | Station/QR flows | Remove non-DML |
| `queue_positions` | TRUNCATE, REFERENCES, TRIGGER, MAINTAIN | — | RPC/RLS only | Remove all residual |
| `staff_accounts` | REFERENCES, TRIGGER, MAINTAIN | SELECT, INSERT, UPDATE, DELETE | Staff authentication/lifecycle | Remove all residual |
| `webhook_events` | TRUNCATE, REFERENCES, TRIGGER, MAINTAIN | — | Future worker boundary | Remove all residual |

## Profile counts

- 21 tables: `TRUNCATE`, `REFERENCES`, `TRIGGER`, `MAINTAIN`.
- 5 tables: `REFERENCES`, `TRIGGER`, `MAINTAIN`.
- 26 tables: `REFERENCES`, `TRIGGER`, `MAINTAIN`.
- 21 tables: `TRUNCATE`.
- `anon`: 0 residual non-DML privileges.
- `authenticated`: 0 residual non-DML privileges.

## Routine matrix

| Routine | Direct PUBLIC ACL | Current caller need | Proposed runtime grants |
| --- | --- | --- | --- |
| `current_user_role()` | Yes | Authenticated RLS | `authenticated` |
| `current_user_hospital_id()` | Yes | Authenticated RLS; service-only invoker RPC | `authenticated`, `service_role` |
| `current_user_staff_id()` | Yes | Authenticated staff RLS | `authenticated` |
| `current_user_subject_id()` | Yes | No stage-29 caller found | None |
| `update_updated_at_column()` | Yes | Trigger execution only | None |

The owner retains inherent execution. `authenticator` retains no function EXECUTE and can only enter runtime roles through its SET-role memberships.

## Default and schema boundary

- Problematic default: `postgres` in `public` grants future relations `TRUNCATE`, `REFERENCES`, `TRIGGER`, `MAINTAIN` to `anon`, `authenticated` and `service_role`.
- `public`: owner `pg_database_owner`; USAGE for `anon`, `authenticated`, `service_role`, `authenticator` and owner.
- `ocais_private`: owner `postgres`; USAGE for owner and `authenticated` only. It is not published to API schemas.
- Do not modify provider-managed `supabase_admin` or Storage defaults in this correction.
