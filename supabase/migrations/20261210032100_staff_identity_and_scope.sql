-- A canonical identity reuses one verified legacy credential anchor. No
-- employee IDs, people or privileges can be inferred from the legacy data.
CREATE TABLE public.staff_identities (
    staff_id uuid PRIMARY KEY REFERENCES public.staff_accounts(id) ON DELETE RESTRICT,
    verified_audit_id uuid NOT NULL REFERENCES public.audit_logs(id) ON DELETE RESTRICT,
    revoked_at timestamptz,
    scope_version uuid NOT NULL DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.staff_memberships (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    staff_id uuid NOT NULL REFERENCES public.staff_identities(staff_id) ON DELETE RESTRICT,
    hospital_id uuid NOT NULL REFERENCES public.hospitals(id) ON DELETE RESTRICT,
    employee_id text NOT NULL CHECK (employee_id <> '' AND employee_id = btrim(employee_id)),
    approval_audit_id uuid REFERENCES public.audit_logs(id) ON DELETE RESTRICT,
    revoked_at timestamptz,
    scope_version uuid NOT NULL DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (staff_id, hospital_id),
    UNIQUE (hospital_id, employee_id),
    UNIQUE (id, hospital_id)
);
ALTER TABLE public.doctors ADD CONSTRAINT doctors_id_hospital_key UNIQUE (id, hospital_id);
CREATE TABLE public.staff_role_grants (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    membership_id uuid NOT NULL,
    hospital_id uuid NOT NULL,
    role public.staff_role NOT NULL CHECK (role IN ('admin', 'doctor', 'receptionist')),
    doctor_id uuid,
    approval_audit_id uuid REFERENCES public.audit_logs(id) ON DELETE RESTRICT,
    revocation_audit_id uuid REFERENCES public.audit_logs(id) ON DELETE RESTRICT,
    revoked_at timestamptz,
    scope_version uuid NOT NULL DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    CHECK ((role = 'doctor') = (doctor_id IS NOT NULL)),
    CHECK (role <> 'admin' OR revoked_at IS NULL OR revocation_audit_id IS NOT NULL),
    FOREIGN KEY (membership_id, hospital_id) REFERENCES public.staff_memberships(id, hospital_id) ON DELETE RESTRICT,
    FOREIGN KEY (doctor_id, hospital_id) REFERENCES public.doctors(id, hospital_id) ON DELETE RESTRICT,
    UNIQUE (membership_id, role)
);
CREATE UNIQUE INDEX staff_role_grants_active_doctor ON public.staff_role_grants(doctor_id)
    WHERE doctor_id IS NOT NULL AND approval_audit_id IS NOT NULL AND revoked_at IS NULL;
CREATE INDEX staff_role_grants_doctor_history ON public.staff_role_grants(doctor_id) WHERE doctor_id IS NOT NULL;

ALTER TABLE public.staff_identities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_role_grants ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.staff_identities, public.staff_memberships, public.staff_role_grants FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON public.staff_identities, public.staff_memberships, public.staff_role_grants TO service_role;

CREATE FUNCTION ocais_private.validate_staff_identity_anchor() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
    PERFORM 1 FROM public.staff_accounts a
    JOIN auth.users u ON u.id = a.auth_user_id
    JOIN public.audit_logs evidence ON evidence.id = NEW.verified_audit_id
    WHERE a.id = NEW.staff_id AND a.deleted_at IS NULL AND a.disabled_at IS NULL
      AND u.email = 'hospital-' || a.id::text || '@staff.ocais.invalid'
      AND u.raw_app_meta_data->>'ocais_reserved' = 'v1'
      AND u.deleted_at IS NULL AND NOT u.is_anonymous
      AND evidence.entity_type = 'authentication' AND evidence.action = 'staff_identity_verified'
      AND evidence.entity_id = a.id
    FOR UPDATE OF a;
    IF NOT FOUND THEN RAISE EXCEPTION 'Verified staff credential anchor required'; END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER validate_staff_identity_anchor BEFORE INSERT ON public.staff_identities
    FOR EACH ROW EXECUTE FUNCTION ocais_private.validate_staff_identity_anchor();

-- Approval references are typed and bound to the intended target. Browser
-- roles cannot insert authentication audit evidence or modify these records.
CREATE FUNCTION ocais_private.validate_staff_approval() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_action text; v_platform boolean := false;
BEGIN
    IF TG_TABLE_NAME = 'staff_memberships' THEN
        v_action := 'staff_membership_approved';
    ELSE
        v_action := 'staff_role_approved';
        v_platform := NEW.role = 'admin';
    END IF;
    IF NEW.approval_audit_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM public.audit_logs e
        WHERE e.id = NEW.approval_audit_id AND e.entity_type = 'authentication'
          AND e.hospital_id = NEW.hospital_id AND e.entity_id = NEW.id AND e.action = v_action
          AND (NOT v_platform OR (e.role = 'superadmin' AND EXISTS (
              SELECT 1 FROM public.platform_operators o WHERE o.id = e.user_id AND o.disabled_at IS NULL)))
    ) THEN RAISE EXCEPTION 'Matching staff approval required'; END IF;
    IF v_platform AND NEW.revoked_at IS NOT NULL THEN
        IF NOT EXISTS (
            SELECT 1 FROM public.audit_logs e JOIN public.platform_operators o ON o.id = e.user_id
            WHERE e.id = NEW.revocation_audit_id AND e.entity_type = 'authentication'
              AND e.hospital_id = NEW.hospital_id AND e.entity_id = NEW.id AND e.action = 'staff_role_revoked'
              AND e.role = 'superadmin' AND o.disabled_at IS NULL
        ) THEN RAISE EXCEPTION 'Platform approval required for Administrator role revocation'; END IF;
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER validate_membership_approval BEFORE INSERT OR UPDATE OF approval_audit_id
    ON public.staff_memberships FOR EACH ROW EXECUTE FUNCTION ocais_private.validate_staff_approval();
CREATE TRIGGER validate_role_approval BEFORE INSERT OR UPDATE OF approval_audit_id, revoked_at, revocation_audit_id
    ON public.staff_role_grants FOR EACH ROW EXECUTE FUNCTION ocais_private.validate_staff_approval();

CREATE FUNCTION ocais_private.fence_staff_scope_edit() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
    IF TG_TABLE_NAME = 'staff_identities' THEN
        IF NEW.staff_id <> OLD.staff_id OR NEW.verified_audit_id <> OLD.verified_audit_id THEN
            RAISE EXCEPTION 'Staff identity provenance is immutable';
        END IF;
    ELSIF TG_TABLE_NAME = 'staff_memberships' THEN
        IF ROW(NEW.id, NEW.staff_id, NEW.hospital_id) IS DISTINCT FROM ROW(OLD.id, OLD.staff_id, OLD.hospital_id) THEN
            RAISE EXCEPTION 'Staff membership scope is immutable';
        END IF;
    ELSIF ROW(NEW.id, NEW.membership_id, NEW.hospital_id, NEW.role, NEW.doctor_id)
       IS DISTINCT FROM ROW(OLD.id, OLD.membership_id, OLD.hospital_id, OLD.role, OLD.doctor_id) THEN
        RAISE EXCEPTION 'Staff role scope is immutable';
    END IF;
    IF NEW IS DISTINCT FROM OLD THEN NEW.scope_version := gen_random_uuid(); END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER fence_staff_identity BEFORE UPDATE ON public.staff_identities
    FOR EACH ROW EXECUTE FUNCTION ocais_private.fence_staff_scope_edit();
CREATE TRIGGER fence_staff_membership BEFORE UPDATE ON public.staff_memberships
    FOR EACH ROW EXECUTE FUNCTION ocais_private.fence_staff_scope_edit();
CREATE TRIGGER fence_staff_role BEFORE UPDATE ON public.staff_role_grants
    FOR EACH ROW EXECUTE FUNCTION ocais_private.fence_staff_scope_edit();

CREATE TABLE ocais_private.staff_context_families (
    id uuid PRIMARY KEY,
    token_hash text NOT NULL UNIQUE REFERENCES public.app_sessions(token_hash)
        ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED
);
CREATE TABLE ocais_private.staff_session_contexts (
    native_id uuid PRIMARY KEY REFERENCES auth.sessions(id) ON DELETE CASCADE,
    family_id uuid NOT NULL REFERENCES ocais_private.staff_context_families(id) ON DELETE CASCADE,
    grant_id uuid NOT NULL REFERENCES public.staff_role_grants(id) ON DELETE RESTRICT,
    scope_versions uuid[] NOT NULL
);
CREATE INDEX staff_session_contexts_family ON ocais_private.staff_session_contexts(family_id);
CREATE TABLE ocais_private.staff_logout_aliases (
    token_hash text PRIMARY KEY,
    family_id uuid NOT NULL REFERENCES ocais_private.staff_context_families(id) ON DELETE CASCADE
);
CREATE INDEX staff_logout_aliases_family ON ocais_private.staff_logout_aliases(family_id);
ALTER TABLE public.auth_challenges
    ADD COLUMN staff_grant_id uuid REFERENCES public.staff_role_grants(id) ON DELETE RESTRICT;

CREATE FUNCTION ocais_private.staff_scope(p_staff uuid, p_grant uuid)
RETURNS TABLE (identity jsonb, versions uuid[])
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT jsonb_strip_nulls(jsonb_build_object(
        'staffId', i.staff_id, 'role', g.role, 'hospitalId', m.hospital_id, 'doctorId', g.doctor_id)),
        ARRAY[i.scope_version, m.scope_version, g.scope_version]
    FROM public.staff_identities i
    JOIN public.staff_memberships m ON m.staff_id = i.staff_id
    JOIN public.hospitals h ON h.id = m.hospital_id AND h.deleted_at IS NULL
    JOIN public.staff_role_grants g ON g.membership_id = m.id AND g.hospital_id = m.hospital_id
    LEFT JOIN public.doctors d ON d.id = g.doctor_id AND d.hospital_id = m.hospital_id AND d.deleted_at IS NULL
    WHERE i.staff_id = p_staff AND g.id = p_grant
      AND i.revoked_at IS NULL AND m.revoked_at IS NULL AND g.revoked_at IS NULL
      AND m.approval_audit_id IS NOT NULL AND g.approval_audit_id IS NOT NULL
      AND (g.role <> 'doctor' OR d.id IS NOT NULL)
$$;

CREATE FUNCTION ocais_private.scoped_staff_identity(p_session public.app_sessions)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_identity jsonb;
BEGIN
    IF p_session.expires_at <= now() OR p_session.assurance IS DISTINCT FROM 'mfa'
       OR p_session.created_at + interval '8 hours' <= now()
       OR p_session.last_active_at + interval '15 minutes' <= now() THEN RETURN NULL; END IF;

    SELECT scope.identity INTO v_identity
    FROM ocais_private.staff_session_contexts c
    JOIN ocais_private.staff_context_families f ON f.id = c.family_id AND f.token_hash = p_session.token_hash
    JOIN auth.sessions native ON native.id = c.native_id
    JOIN auth.users u ON u.id = native.user_id
    JOIN public.staff_accounts a ON a.id = p_session.staff_id AND a.auth_user_id = u.id
    CROSS JOIN LATERAL ocais_private.staff_scope(a.id, c.grant_id) scope
    WHERE c.native_id = p_session.auth_session_id AND scope.versions = c.scope_versions
      AND a.credential_version = p_session.staff_version AND a.disabled_at IS NULL AND a.deleted_at IS NULL
      AND u.email = 'hospital-' || a.id::text || '@staff.ocais.invalid'
      AND u.deleted_at IS NULL AND NOT u.is_anonymous AND (u.banned_until IS NULL OR u.banned_until <= now())
      AND (native.not_after IS NULL OR native.not_after > now());
    RETURN v_identity;
END;
$$;

-- Existing wide hospital-wide policies on sensitive data are not sufficient
-- for shared staff. Leave legacy behavior unchanged, but fail closed for a
-- scoped context until those specific resource policies are delivered.
CREATE FUNCTION ocais_private.is_scoped_staff_bearer() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT EXISTS (SELECT 1 FROM ocais_private.staff_session_contexts c
        JOIN auth.sessions n ON n.id = c.native_id
        WHERE c.native_id::text = auth.jwt()->>'session_id' AND n.user_id = auth.uid())
$$;
DO $$
DECLARE v_table text;
BEGIN
    FOREACH v_table IN ARRAY ARRAY['patients','family_members','appointments','payments','prescriptions',
        'audit_logs','queue_positions','hospital_devices','notifications','notification_deliveries'] LOOP
        EXECUTE format('CREATE POLICY phase_5c_scoped_staff_deferred ON public.%I AS RESTRICTIVE FOR ALL TO authenticated
            USING (NOT (SELECT ocais_private.is_scoped_staff_bearer()))
            WITH CHECK (NOT (SELECT ocais_private.is_scoped_staff_bearer()))', v_table);
    END LOOP;
    FOREACH v_table IN ARRAY ARRAY['doctors','doctor_schedules','clinic_holidays','digital_forms'] LOOP
        EXECUTE format('CREATE POLICY phase_5c_scoped_staff_no_update ON public.%I AS RESTRICTIVE FOR UPDATE TO authenticated
            USING (NOT (SELECT ocais_private.is_scoped_staff_bearer()))
            WITH CHECK (NOT (SELECT ocais_private.is_scoped_staff_bearer()))', v_table);
        EXECUTE format('CREATE POLICY phase_5c_scoped_staff_no_insert ON public.%I AS RESTRICTIVE FOR INSERT TO authenticated
            WITH CHECK (NOT (SELECT ocais_private.is_scoped_staff_bearer()))', v_table);
        EXECUTE format('CREATE POLICY phase_5c_scoped_staff_no_delete ON public.%I AS RESTRICTIVE FOR DELETE TO authenticated
            USING (NOT (SELECT ocais_private.is_scoped_staff_bearer()))', v_table);
    END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION ocais_private.validate_staff_identity_anchor(), ocais_private.validate_staff_approval(),
    ocais_private.fence_staff_scope_edit(), ocais_private.staff_scope(uuid, uuid),
    ocais_private.scoped_staff_identity(public.app_sessions), ocais_private.is_scoped_staff_bearer()
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION ocais_private.is_scoped_staff_bearer() TO authenticated;

CREATE OR REPLACE FUNCTION ocais_private.session_identity(p_session public.app_sessions)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_user_id uuid;
    v_user_email text;
    v_identity jsonb;
BEGIN
    IF p_session.portal = 'hospital' AND EXISTS (
        SELECT 1 FROM public.staff_identities WHERE staff_id = p_session.staff_id
    ) THEN RETURN ocais_private.scoped_staff_identity(p_session); END IF;
    IF p_session.expires_at <= now() OR p_session.auth_session_id IS NULL THEN
        RETURN NULL;
    END IF;
    SELECT s.user_id, u.email INTO v_user_id, v_user_email FROM auth.sessions s
    JOIN auth.users u ON u.id = s.user_id
    WHERE s.id = p_session.auth_session_id
      AND (s.not_after IS NULL OR s.not_after > now())
      AND (u.banned_until IS NULL OR u.banned_until <= now())
      AND u.deleted_at IS NULL AND NOT u.is_anonymous;
    IF v_user_id IS NULL THEN
        RETURN NULL;
    END IF;

    IF p_session.portal = 'hospital' AND p_session.assurance = 'mfa'
       AND p_session.created_at + interval '8 hours' > now()
       AND p_session.last_active_at + interval '15 minutes' > now() THEN
        SELECT jsonb_strip_nulls(jsonb_build_object('role', a.role, 'hospitalId', a.hospital_id,
                   'staffId', a.id, 'doctorId', a.doctor_id)) INTO v_identity
        FROM public.staff_accounts a
        JOIN public.hospitals h ON h.id = a.hospital_id AND h.deleted_at IS NULL
        LEFT JOIN public.doctors d ON d.id = a.doctor_id AND d.hospital_id = a.hospital_id AND d.deleted_at IS NULL
        WHERE a.id = p_session.staff_id AND a.auth_user_id = v_user_id
          AND v_user_email = 'hospital-' || a.id::text || '@staff.ocais.invalid'
          AND a.role IN ('doctor', 'admin', 'receptionist')
          AND (a.role <> 'doctor' OR d.id IS NOT NULL)
          AND a.credential_version = p_session.staff_version
          AND a.disabled_at IS NULL AND a.deleted_at IS NULL;

    ELSIF p_session.portal = 'admin' AND p_session.assurance = 'mfa'
       AND p_session.created_at + interval '8 hours' > now()
       AND p_session.last_active_at + interval '5 minutes' > now() THEN
        SELECT jsonb_build_object('role', 'superadmin', 'operatorId', o.id) INTO v_identity
        FROM public.platform_operators o
        WHERE o.auth_user_id = v_user_id AND o.disabled_at IS NULL AND o.epoch::text = p_session.operator_epoch
          AND v_user_email = 'admin-' || o.id::text || '@staff.ocais.invalid';

    ELSIF p_session.portal = 'patient' AND p_session.assurance IN ('otp', 'mfa')
       AND p_session.created_at + interval '30 days' > now() THEN
        SELECT jsonb_build_object('role', 'patient', 'patientId', p.id, 'authUserId', u.id) INTO v_identity
        FROM public.patients p JOIN auth.users u ON u.id = p.user_id
        WHERE p.user_id = v_user_id AND p.deleted_at IS NULL AND u.phone_confirmed_at IS NOT NULL AND u.email IS NULL;
    END IF;
    RETURN v_identity;
END;
$$;
