# Hosted ACL corrective proposal — Phase 5E.3

**Status: proposed only; not authorized or implemented.** The accepted migration chain ends at migration 28. Any correction must be a new additive migration after owner review and provider/ACL confirmation; existing migrations remain byte-for-byte unchanged.

## Findings

The hosted-like Phase 5E.2 rehearsal reproduced the hosted defaults at stage 12, applied all 16 accepted migrations, and then exercised the current application under final effective privileges. Two current server-only calls returned PostgreSQL `42501`:

| Caller | Exact current operation | Missing effective access | Security-sensitive result |
| --- | --- | --- | --- |
| [Patient onboarding](../../packages/auth/src/patient-portal.ts#L46) | `service.from('patients').select('id').eq('user_id', verifiedSubject).is('deleted_at', null).maybeSingle()` | No service-role `SELECT` on `public.patients`; the subject lookup can fail closed | Existing verified patient cannot be distinguished from a first-time patient, so onboarding cannot safely continue. |
| [Authentication audit writer](../../packages/auth/src/service.ts#L236) | `service.from('audit_logs').insert(authAuditRecord(event))` | No service-role `INSERT` on `public.audit_logs` | Authentication/session events cannot be recorded; callers receive the generic audit-write failure. |

Migration 19 intentionally revokes all table-level privileges on `patients` and `audit_logs` from `PUBLIC`, `anon` and `authenticated`. PostgreSQL privileges and RLS are separate: `service_role` bypassing RLS does not bypass missing table/column ACLs.

## Recommended additive correction

Use two fixed, server-only, action-specific RPCs in `public`, both owned by the approved application/schema owner:

1. `public.patient_profile_exists_for_subject(p_subject uuid) RETURNS boolean`
   - `STRICT`, `STABLE`, `SECURITY DEFINER`, `SET search_path = ''`;
   - returns `EXISTS (SELECT 1 FROM public.patients WHERE user_id = p_subject AND deleted_at IS NULL)`;
   - exposes no patient ID, phone, clinical field or list operation;
   - replaces the direct Supabase table read above.
2. `public.record_authentication_audit_event(p_action text, p_role text, p_request_id uuid, p_actor_id uuid, p_hospital_id uuid) RETURNS void`
   - `VOLATILE`, `SECURITY DEFINER`, `SET search_path = ''`;
   - accepts only the current authentication action/role allowlists;
   - fixes `entity_type = 'authentication'` and derives `entity_id = coalesce(p_actor_id, p_request_id)`;
   - inserts only `action`, `role`, `request_id`, `user_id`, `hospital_id`, `entity_type` and `entity_id`, leaving immutable generated/audit context columns to table defaults or authorized database controls;
   - rejects invalid action/role combinations and null request ID without returning record values;
   - replaces the direct `audit_logs` insert above.

Both functions must immediately revoke the default `PUBLIC` execute privilege and grant only `service_role`. `anon`, `authenticated`, `authenticator` and `PUBLIC` must remain denied. The existing RLS state remains enabled; no table-level service grant is needed.

The exact future migration may use this SQL shape, subject to owner/provider review and generated-type verification:

```sql
CREATE FUNCTION public.patient_profile_exists_for_subject(p_subject uuid)
RETURNS boolean
LANGUAGE sql STABLE STRICT SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.patients
    WHERE user_id = p_subject AND deleted_at IS NULL
  );
$$;

REVOKE ALL ON FUNCTION public.patient_profile_exists_for_subject(uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.patient_profile_exists_for_subject(uuid)
  TO service_role;

CREATE FUNCTION public.record_authentication_audit_event(
  p_action text, p_role text, p_request_id uuid, p_actor_id uuid, p_hospital_id uuid
)
RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF p_request_id IS NULL
     OR p_action NOT IN (
       'auth_success','auth_failure','mfa_challenge','mfa_success','mfa_failure',
       'session_created','session_revoked','credential_rotated',
       'account_deactivated','suspicious_attempt'
     )
     OR p_role NOT IN (
       'patient','doctor','receptionist','admin','superadmin','station','unknown'
     ) THEN
    RAISE EXCEPTION 'Invalid authentication audit event';
  END IF;

  INSERT INTO public.audit_logs
    (action, role, request_id, user_id, hospital_id, entity_type, entity_id)
  VALUES
    (p_action, p_role, p_request_id, p_actor_id, p_hospital_id,
     'authentication', coalesce(p_actor_id, p_request_id));
END;
$$;

REVOKE ALL ON FUNCTION public.record_authentication_audit_event(
  text,text,uuid,uuid,uuid
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_authentication_audit_event(
  text,text,uuid,uuid,uuid
) TO service_role;
```

The illustrative SQL is not a committed migration file. A future implementation must use the pinned Supabase migration tool, inspect the current default ACL behavior, verify object owner/qualified names, generate public types only if the schema surface changes, and run Security Advisor after the isolated apply.

## Application changes required later

- In `patient-portal.ts`, call `service.rpc('patient_profile_exists_for_subject', { p_subject: state.userId })` and treat only a boolean `true` as existing. Preserve the current fail-closed behavior on error.
- In `service.ts`, call `service.rpc('record_authentication_audit_event', { ... })` with the exact existing normalized fields. Keep the existing typed event validation at the application boundary and retain the generic error message.
- Add no public client route and no direct table grant.

## Security rationale and alternatives

Direct column grants are the smallest schema change:

```sql
GRANT SELECT (id, user_id, deleted_at) ON public.patients TO service_role;
GRANT INSERT (action, role, request_id, user_id, hospital_id, entity_type, entity_id)
  ON public.audit_logs TO service_role;
```

They would repair the calls with no application edit, but create durable direct Data API table surfaces for a bypass-RLS service principal and do not enforce the authentication event semantics. They are retained as a fallback only if the RPC path is proven incompatible. Full-table grants, RLS disabling, direct `PUBLIC` execution, or restoring local fixture ACLs are not acceptable.

## Required regression and evidence

Before any future implementation:

1. Add a failing synthetic assertion for both current callers under the hosted-like ACL profile. The signed suite must fail for the missing access, not a fixture credential/transport issue.
2. Prove accepted migration files remain unchanged; create one new ordered migration after migration 28.
3. Assert the two functions exist once, have fixed empty search paths, expected owners, and effective execute only for `service_role`.
4. Assert `PUBLIC`, `anon`, `authenticated` and `authenticator` still cannot execute either function; `service_role` cannot SELECT/INSERT/UPDATE/DELETE the protected tables except through the approved RPC.
5. Check patient existence for matching, wrong, null, deleted and cross-tenant synthetic subjects; wrong subject must return false/deny and must not expose an ID.
6. Check audit insert for each accepted action/role class and reject unknown action/role, null request, arbitrary `entity_type`, arbitrary `entity_id`, malformed IDs and client execution.
7. Verify `authAuditRecord` still validates and redacts; audit failure remains non-secret and observable to the trusted server; no raw record values are logged.
8. Run DB/RLS/signed Auth, unit/contract, Chromium/transport, smoke, fresh 28+1, populated 12→28+1, generated-type and effective-privilege tests.
9. Re-run hosted-like ACL comparison after an authorized isolated correction, then Security Advisor. Do not apply to hosted until the [migration checklist](./V2_HOSTED_MIGRATION_EXECUTION_CHECKLIST.md) gates pass.

## Residual grants

The proposal does not address the broader service-role default/object privileges noted in the [least-privilege assessment](./V2_DATABASE_LEAST_PRIVILEGE_ASSESSMENT.md). Those require a separate review of every active caller, defaults, triggers, legacy RPCs and rollback semantics. This proposal is intentionally limited to the two demonstrated current-operation failures.
