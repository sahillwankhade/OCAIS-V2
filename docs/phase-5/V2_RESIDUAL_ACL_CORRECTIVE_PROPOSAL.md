# Residual ACL corrective proposal — Phase 5E.3B

**Proposed only. No migration or DDL was implemented.** The proposed change is one additive migration after owner approval and provider recheck. Existing migrations 1–29 remain immutable.

## Proposed migration scope

1. Remove `TRUNCATE`, `REFERENCES`, `TRIGGER` and `MAINTAIN` from `service_role` on the 21 objects identified in the [matrix](./V2_RESIDUAL_DATABASE_PRIVILEGE_MATRIX.md).
2. Remove `REFERENCES`, `TRIGGER` and `MAINTAIN` from `service_role` on `auth_challenges`, `auth_factors`, `auth_operator_invitations`, `platform_operators` and `staff_accounts`.
3. Remove the broad future-table default in `public` for owner `postgres` from `anon`, `authenticated` and `service_role`.
4. Revoke PUBLIC execution on the five helper routines and grant only the roles proven necessary by current callers.

Illustrative shape:

```sql
REVOKE TRUNCATE, REFERENCES, TRIGGER, MAINTAIN
  ON TABLE public.app_sessions, public.appointments, public.audit_logs,
    public.auth_attempts, public.auth_patient_pending, public.auth_provider_state,
    public.clinic_holidays, public.digital_forms, public.doctor_schedules,
    public.doctors, public.family_members, public.hospital_devices, public.hospitals,
    public.notification_deliveries, public.notifications, public.patients,
    public.payments, public.prescriptions, public.qr_nonces,
    public.queue_positions, public.webhook_events
  FROM service_role;

REVOKE REFERENCES, TRIGGER, MAINTAIN
  ON TABLE public.auth_challenges, public.auth_factors,
    public.auth_operator_invitations, public.platform_operators,
    public.staff_accounts
  FROM service_role;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLES
  FROM anon, authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.current_user_role() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.current_user_role() TO authenticated;
REVOKE EXECUTE ON FUNCTION public.current_user_hospital_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.current_user_hospital_id() TO authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.current_user_staff_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.current_user_staff_id() TO authenticated;
REVOKE EXECUTE ON FUNCTION public.current_user_subject_id() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.update_updated_at_column() FROM PUBLIC;
```

The migration must not alter service DML, column projections, RLS policies, `authenticator` membership, private-schema usage, native Auth/Storage objects or `supabase_admin` defaults.

## Required regression plan

- Direct/effective ACL assertions for all 26 objects and exact privilege masks.
- Default-ACL test using a rolled-back synthetic relation.
- `anon`, `authenticated`, `authenticator`, `service_role` and PUBLIC function execution checks.
- Signed patient/staff/admin/station RLS evidence; no policy regression.
- Trigger-update proof without direct PUBLIC helper execution.
- Existing service DML and fixed RPCs remain functional.
- Direct-table denials and all 161 accepted cases remain green.
- Fresh migration 1→30 and populated stage-29→30 rehearsal after authorization.
- Security Advisor and hosted-like ACL comparison; provider verification remains separate.

## Approval and provider gate

SU-591012 remains **PENDING** and does not confirm managed default ACL, executor or function ownership behavior. Hosted application requires separate owner approval after provider evidence, backup/restore readiness and the B06 gates.
