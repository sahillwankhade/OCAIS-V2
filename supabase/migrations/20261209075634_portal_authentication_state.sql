-- Portal token state is separate from the application identity and its absolute lifetime.
CREATE TABLE public.auth_provider_state (
    token_hash text PRIMARY KEY REFERENCES public.app_sessions(token_hash) ON DELETE CASCADE,
    auth_session_id uuid NOT NULL UNIQUE REFERENCES auth.sessions(id) ON DELETE CASCADE,
    encrypted_state text NOT NULL,
    access_expires_at timestamptz NOT NULL,
    refresh_lease uuid,
    refresh_started_at timestamptz,
    CHECK ((refresh_lease IS NULL) = (refresh_started_at IS NULL))
);

CREATE TABLE public.auth_patient_pending (
    token_hash text PRIMARY KEY CHECK (token_hash ~ '^[a-f0-9]{64}$'),
    auth_session_id uuid NOT NULL UNIQUE REFERENCES auth.sessions(id) ON DELETE CASCADE,
    auth_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    encrypted_state text NOT NULL,
    remember boolean NOT NULL,
    operation uuid,
    expires_at timestamptz NOT NULL DEFAULT now() + interval '5 minutes'
);

CREATE INDEX auth_patient_pending_expires ON public.auth_patient_pending(expires_at);
ALTER TABLE public.auth_provider_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auth_patient_pending ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.auth_provider_state, public.auth_patient_pending FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.auth_provider_state TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.auth_patient_pending TO service_role;

CREATE FUNCTION ocais_private.canonical_auth_phone(p_phone text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
    SELECT CASE
        WHEN regexp_replace(p_phone, '[ ()-]', '', 'g') ~ '^[6-9][0-9]{9}$'
            THEN '+91' || regexp_replace(p_phone, '[ ()-]', '', 'g')
        WHEN regexp_replace(p_phone, '[ ()-]', '', 'g') ~ '^91[6-9][0-9]{9}$'
            THEN '+' || regexp_replace(p_phone, '[ ()-]', '', 'g')
        WHEN regexp_replace(p_phone, '[ ()-]', '', 'g') ~ '^\+[1-9][0-9]{7,14}$'
            THEN regexp_replace(p_phone, '[ ()-]', '', 'g')
    END
$$;
REVOKE ALL ON FUNCTION ocais_private.canonical_auth_phone(text) FROM PUBLIC, anon, authenticated;

CREATE FUNCTION ocais_private.patient_assurance(p_native_id uuid, p_user_id uuid, p_fresh boolean)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT EXISTS (
        SELECT 1 FROM auth.sessions s JOIN auth.users u ON u.id = s.user_id
        WHERE s.id = p_native_id AND s.user_id = p_user_id
          AND NOT u.is_anonymous AND u.deleted_at IS NULL
          AND (u.banned_until IS NULL OR u.banned_until <= now())
          AND (s.not_after IS NULL OR s.not_after > now())
          AND u.phone_confirmed_at IS NOT NULL AND u.email IS NULL
          AND (NOT p_fresh OR EXISTS (
            SELECT 1 FROM auth.mfa_amr_claims amr WHERE amr.session_id = s.id
              AND amr.authentication_method = 'otp' AND amr.created_at > now() - interval '5 minutes'
          ))
          AND (s.aal = 'aal2' OR NOT EXISTS (
            SELECT 1 FROM auth.mfa_factors f WHERE f.user_id = u.id AND f.status = 'verified'
          ))
    )
$$;
REVOKE ALL ON FUNCTION ocais_private.patient_assurance(uuid, uuid, boolean) FROM PUBLIC, anon, authenticated;

CREATE FUNCTION ocais_private.portal_session_identity(p_session public.app_sessions)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_identity jsonb := ocais_private.session_identity(p_session);
BEGIN
    IF v_identity IS NULL OR p_session.portal <> 'patient' THEN RETURN v_identity; END IF;
    IF NOT ocais_private.patient_assurance(p_session.auth_session_id, (v_identity->>'authUserId')::uuid, false)
       OR NOT EXISTS (
           SELECT 1 FROM public.patients p JOIN auth.users u ON u.id = p.user_id
           WHERE p.id = (v_identity->>'patientId')::uuid AND ocais_private.canonical_auth_phone(p.phone) = '+' || ltrim(u.phone, '+')
       ) THEN RETURN NULL; END IF;
    RETURN v_identity;
END;
$$;
REVOKE ALL ON FUNCTION ocais_private.portal_session_identity(public.app_sessions) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION ocais_private.bound_identity()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT ocais_private.portal_session_identity(s)
    FROM public.app_sessions s JOIN auth.sessions native ON native.id = s.auth_session_id
    WHERE native.user_id = auth.uid() AND native.id::text = auth.jwt()->>'session_id'
      AND auth.jwt()->>'role' = 'authenticated' AND auth.jwt()->>'aud' = 'authenticated'
      AND (native.aal <> 'aal2' OR s.portal <> 'patient' OR auth.jwt()->>'aal' = 'aal2')
$$;

CREATE OR REPLACE FUNCTION public.touch_auth_session(p_token_hash text, p_portal text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_session public.app_sessions;
    v_identity jsonb;
BEGIN
    SELECT * INTO v_session FROM public.app_sessions s WHERE s.token_hash = p_token_hash AND s.portal = p_portal FOR UPDATE;
    IF NOT FOUND THEN RETURN NULL; END IF;
    v_identity := ocais_private.portal_session_identity(v_session);
    IF v_identity IS NULL THEN RETURN NULL; END IF;
    UPDATE public.app_sessions SET last_active_at = greatest(last_active_at, now()) WHERE token_hash = p_token_hash;
    RETURN jsonb_build_object('identity', v_identity, 'portal', v_session.portal,
        'authenticatedAt', extract(epoch FROM v_session.created_at) * 1000,
        'expiresAt', extract(epoch FROM v_session.expires_at) * 1000);
END;
$$;

CREATE OR REPLACE FUNCTION public.open_patient_session(
    p_auth_session_id uuid, p_auth_user_id uuid, p_token_hash text, p_remember boolean
)
RETURNS timestamptz LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_session public.app_sessions;
    v_expires timestamptz := now() + CASE WHEN p_remember THEN interval '30 days' ELSE interval '8 hours' END;
BEGIN
    IF p_token_hash IS NULL OR p_token_hash !~ '^[a-f0-9]{64}$'
       OR NOT ocais_private.patient_assurance(p_auth_session_id, p_auth_user_id, true) THEN RETURN NULL; END IF;

    v_session := ROW(p_token_hash, '{}'::jsonb, v_expires, NULL, NULL, NULL, now(), p_auth_session_id,
                     now(), 'otp', 'patient')::public.app_sessions;
    v_session.identity := ocais_private.portal_session_identity(v_session);
    IF v_session.identity IS NULL THEN RETURN NULL; END IF;
    INSERT INTO public.app_sessions SELECT (v_session).* ON CONFLICT (auth_session_id) DO NOTHING;
    IF NOT FOUND THEN RETURN NULL; END IF;
    RETURN v_expires;
END;
$$;

CREATE FUNCTION public.complete_patient_onboarding(
    p_pending_hash text, p_session_hash text, p_encrypted_state text,
    p_access_expires timestamptz, p_full_name text DEFAULT NULL,
    p_age integer DEFAULT NULL, p_gender public.gender_type DEFAULT NULL
)
RETURNS timestamptz LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_pending public.auth_patient_pending;
    v_phone text;
    v_patient uuid;
    v_expires timestamptz;
BEGIN
    SELECT * INTO v_pending FROM public.auth_patient_pending WHERE token_hash = p_pending_hash AND expires_at > now() AND operation IS NULL FOR UPDATE;
    IF NOT FOUND OR NOT ocais_private.patient_assurance(v_pending.auth_session_id, v_pending.auth_user_id, true) THEN
        RETURN NULL;
    END IF;
    SELECT '+' || ltrim(u.phone, '+') INTO v_phone FROM auth.users u WHERE u.id = v_pending.auth_user_id;
    IF v_phone IS NULL OR v_phone !~ '^\+[1-9][0-9]{7,14}$' THEN RETURN NULL; END IF;
    SELECT id INTO v_patient FROM public.patients WHERE user_id = v_pending.auth_user_id AND deleted_at IS NULL;

    IF v_patient IS NULL THEN
        PERFORM pg_advisory_xact_lock(hashtextextended(v_phone, 1087));
        IF EXISTS (
            SELECT 1 FROM public.patients WHERE ocais_private.canonical_auth_phone(phone) = v_phone
              AND user_id IS DISTINCT FROM v_pending.auth_user_id
        ) THEN RETURN NULL; END IF;
        IF char_length(btrim(p_full_name)) NOT BETWEEN 2 AND 100 OR p_full_name IS NULL
           OR p_age NOT BETWEEN 0 AND 125 OR p_age IS NULL OR p_gender IS NULL THEN RETURN NULL; END IF;
        INSERT INTO public.patients(user_id, phone, prn, full_name, age, gender)
        VALUES (v_pending.auth_user_id, v_phone, gen_random_uuid()::text, btrim(p_full_name), p_age, p_gender)
        ON CONFLICT DO NOTHING;
        SELECT id INTO v_patient FROM public.patients WHERE user_id = v_pending.auth_user_id AND deleted_at IS NULL;
        IF v_patient IS NULL THEN RETURN NULL; END IF;
    END IF;

    v_expires := public.open_patient_session(v_pending.auth_session_id, v_pending.auth_user_id, p_session_hash, v_pending.remember);
    IF v_expires IS NULL THEN RAISE EXCEPTION 'Patient session could not be opened'; END IF;
    INSERT INTO public.auth_provider_state(token_hash, auth_session_id, encrypted_state, access_expires_at)
        VALUES (p_session_hash, v_pending.auth_session_id, p_encrypted_state, p_access_expires);
    DELETE FROM public.auth_patient_pending WHERE token_hash = p_pending_hash;
    RETURN v_expires;
END;
$$;

REVOKE ALL ON FUNCTION public.complete_patient_onboarding(text, text, text, timestamptz, text, integer, public.gender_type)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_patient_onboarding(text, text, text, timestamptz, text, integer, public.gender_type)
    TO service_role;
CREATE TABLE public.auth_operator_invitations (
    token_hash text PRIMARY KEY CHECK (token_hash ~ '^[a-f0-9]{64}$'),
    portal text NOT NULL CHECK (portal IN ('hospital', 'admin')),
    account_id uuid NOT NULL,
    account_version uuid NOT NULL,
    expires_at timestamptz NOT NULL DEFAULT now() + interval '24 hours',
    UNIQUE (portal, account_id)
);
ALTER TABLE public.auth_operator_invitations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.auth_operator_invitations FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.auth_operator_invitations TO service_role;
ALTER TABLE public.auth_challenges ADD COLUMN factor_id uuid, ADD COLUMN encrypted_factor text;

CREATE FUNCTION public.prepare_operator_enrollment(
    p_challenge_hash text, p_portal text, p_invitation_hash text, p_factor_id uuid, p_encrypted_factor text
)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_pending public.auth_challenges;
BEGIN
    SELECT * INTO v_pending FROM public.auth_challenges
    WHERE token_hash = p_challenge_hash AND portal = p_portal AND purpose = 'verify_mfa' AND expires_at > now()
    FOR UPDATE;
    IF NOT FOUND OR p_factor_id IS NULL OR p_encrypted_factor IS NULL OR EXISTS (
        SELECT 1 FROM public.auth_factors WHERE portal = v_pending.portal AND account_id = v_pending.account_id
    ) THEN RETURN false; END IF;
    DELETE FROM public.auth_operator_invitations
    WHERE token_hash = p_invitation_hash AND portal = v_pending.portal AND account_id = v_pending.account_id
      AND account_version = v_pending.account_version AND expires_at > now();
    IF NOT FOUND THEN RETURN false; END IF;
    UPDATE public.auth_challenges SET purpose = 'enroll_mfa', factor_id = p_factor_id, encrypted_factor = p_encrypted_factor
        WHERE token_hash = p_challenge_hash;
    RETURN true;
END;
$$;

CREATE FUNCTION public.finish_enrolled_operator_login(
    p_challenge_hash text, p_factor_id uuid, p_step bigint, p_auth_session_id uuid, p_token_hash text, p_portal text
)
RETURNS timestamptz LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_pending public.auth_challenges; v_expires timestamptz;
BEGIN
    SELECT * INTO v_pending FROM public.auth_challenges
    WHERE token_hash = p_challenge_hash AND portal = p_portal AND purpose = 'enroll_mfa'
      AND expires_at > now() AND factor_id = p_factor_id;
    IF NOT FOUND THEN RETURN NULL; END IF;

    IF p_portal = 'hospital' THEN
        PERFORM 1 FROM public.staff_accounts a WHERE a.id = v_pending.account_id FOR UPDATE;
    ELSIF p_portal = 'admin' THEN
        PERFORM 1 FROM public.platform_operators o WHERE o.id = v_pending.account_id FOR UPDATE;
    END IF;
    IF NOT FOUND THEN RETURN NULL; END IF;

    UPDATE public.auth_challenges SET purpose = 'verify_mfa'
    WHERE token_hash = p_challenge_hash AND purpose = 'enroll_mfa' AND expires_at > now();
    IF NOT FOUND THEN RETURN NULL; END IF;
    INSERT INTO public.auth_factors(id, portal, account_id, encrypted_secret)
        VALUES (p_factor_id, p_portal, v_pending.account_id, v_pending.encrypted_factor);
    v_expires := public.finish_operator_login(p_challenge_hash, p_factor_id, p_step, p_auth_session_id, p_token_hash, p_portal);
    IF v_expires IS NULL THEN RAISE EXCEPTION 'Enrollment could not be verified'; END IF;
    RETURN v_expires;
END;
$$;

CREATE FUNCTION public.reset_hospital_operator(
    p_actor_session_hash text, p_target_id uuid, p_new_hash text, p_invitation_hash text, p_request_id uuid
)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_session public.app_sessions;
    v_identity jsonb;
    v_target public.staff_accounts;
    v_factor_reset boolean := p_invitation_hash IS NOT NULL;
BEGIN
    SELECT * INTO v_session FROM public.app_sessions
    WHERE token_hash = p_actor_session_hash AND portal = 'hospital' AND created_at > now() - interval '5 minutes';
    IF NOT FOUND THEN RETURN false; END IF;
    v_identity := ocais_private.portal_session_identity(v_session);
    IF v_identity->>'role' IS DISTINCT FROM 'admin' OR v_session.staff_id = p_target_id THEN RETURN false; END IF;
    SELECT * INTO v_target FROM public.staff_accounts
    WHERE id = p_target_id AND deleted_at IS NULL AND disabled_at IS NULL
      AND hospital_id = (v_identity->>'hospitalId')::uuid AND role IN ('doctor', 'receptionist', 'admin')
    FOR UPDATE;
    IF NOT FOUND OR (v_factor_reset AND p_invitation_hash !~ '^[a-f0-9]{64}$')
       OR (p_new_hash IS NULL AND NOT v_factor_reset) THEN RETURN false; END IF;
    IF p_new_hash IS NOT NULL THEN
        UPDATE public.staff_accounts SET pin_hash = p_new_hash WHERE id = p_target_id;
    END IF;
    IF NOT public.invalidate_operator_sessions(p_target_id, 'hospital', v_factor_reset) THEN RETURN false; END IF;
    DELETE FROM public.auth_operator_invitations WHERE portal = 'hospital' AND account_id = p_target_id;
    IF v_factor_reset THEN
        INSERT INTO public.auth_operator_invitations(token_hash, portal, account_id, account_version)
            SELECT p_invitation_hash, 'hospital', id, credential_version FROM public.staff_accounts WHERE id = p_target_id;
    END IF;
    INSERT INTO public.audit_logs(hospital_id, user_id, role, action, entity_type, entity_id, request_id)
    VALUES (v_target.hospital_id, v_session.staff_id, 'admin',
        CASE WHEN v_factor_reset THEN 'mfa_reset' ELSE 'credential_rotated' END,
        'authentication', p_target_id, p_request_id);
    RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.prepare_operator_enrollment(text, text, text, uuid, text),
    public.finish_enrolled_operator_login(text, uuid, bigint, uuid, text, text),
    public.reset_hospital_operator(text, uuid, text, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.prepare_operator_enrollment(text, text, text, uuid, text),
    public.finish_enrolled_operator_login(text, uuid, bigint, uuid, text, text),
    public.reset_hospital_operator(text, uuid, text, text, uuid) TO service_role;
-- Reserve internal principals at the Auth database boundary. User metadata is
-- editable by callers, so the reservation requires service-managed app metadata.
CREATE FUNCTION ocais_private.guard_reserved_auth_user()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE v_user auth.users;
BEGIN
    IF TG_OP = 'UPDATE' AND (
        (lower(coalesce(OLD.email, '')) LIKE '%@staff.ocais.invalid'
         AND ROW(NEW.email, NEW.phone) IS DISTINCT FROM ROW(OLD.email, OLD.phone))
        OR (lower(coalesce(NEW.email, '')) LIKE '%@staff.ocais.invalid' AND OLD.email IS DISTINCT FROM NEW.email)
    ) THEN
        RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Account identity cannot be changed';
    END IF;
    -- GoTrue assigns admin-supplied app metadata later in its creation transaction.
    SELECT * INTO v_user FROM auth.users WHERE id = NEW.id;
    IF FOUND AND lower(coalesce(v_user.email, '')) LIKE '%@staff.ocais.invalid' AND (
        v_user.email !~ '^(hospital|admin)-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}@staff\.ocais\.invalid$'
        OR v_user.raw_app_meta_data->>'ocais_reserved' IS DISTINCT FROM 'v1'
        OR NULLIF(v_user.phone, '') IS NOT NULL
    ) THEN
        RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Account identity cannot be created or changed';
    END IF;
    RETURN NULL;
END;
$$;

CREATE FUNCTION ocais_private.guard_reserved_auth_provider()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
    IF NEW.provider IS DISTINCT FROM 'email' AND EXISTS (
        SELECT 1 FROM auth.users u WHERE u.id = NEW.user_id AND lower(u.email) LIKE '%@staff.ocais.invalid'
    ) THEN
        RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Account identity cannot be linked';
    END IF;
    RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION ocais_private.guard_reserved_auth_user(), ocais_private.guard_reserved_auth_provider()
    FROM PUBLIC, anon, authenticated;
CREATE CONSTRAINT TRIGGER ocais_reserved_auth_user AFTER INSERT OR UPDATE OF email, phone, raw_app_meta_data ON auth.users
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION ocais_private.guard_reserved_auth_user();
CREATE TRIGGER ocais_reserved_auth_provider BEFORE INSERT OR UPDATE OF user_id, provider ON auth.identities
FOR EACH ROW EXECUTE FUNCTION ocais_private.guard_reserved_auth_provider();

CREATE FUNCTION public.lookup_reserved_principal(p_account_id uuid, p_portal text)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT u.id FROM auth.users u
    WHERE p_portal IN ('hospital', 'admin') AND u.raw_app_meta_data->>'ocais_reserved' = 'v1'
      AND u.email = p_portal || '-' || p_account_id::text || '@staff.ocais.invalid'
      AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL AND NOT u.is_anonymous
$$;

CREATE FUNCTION public.issue_operator_onboarding(
    p_account_id uuid, p_portal text, p_hospital_id uuid, p_auth_user_id uuid,
    p_credential_hash text, p_invitation_hash text, p_operator_reference uuid, p_recovery boolean DEFAULT false
)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_version uuid;
BEGIN
    IF p_auth_user_id IS NULL OR public.lookup_reserved_principal(p_account_id, p_portal) IS DISTINCT FROM p_auth_user_id
       OR p_invitation_hash IS NULL OR p_invitation_hash !~ '^[a-f0-9]{64}$' OR p_credential_hash IS NULL
       OR p_operator_reference IS NULL THEN RETURN false; END IF;

    IF p_recovery AND (p_portal <> 'admin' OR NOT EXISTS (
        SELECT 1 FROM public.platform_operators WHERE id = p_account_id AND auth_user_id = p_auth_user_id
    )) THEN RETURN false; END IF;
    IF p_portal = 'hospital' THEN
        IF NOT EXISTS (
            SELECT 1 FROM public.hospitals h WHERE h.id = p_hospital_id AND h.deleted_at IS NULL
        ) THEN RETURN false; END IF;
        UPDATE public.staff_accounts SET auth_user_id = p_auth_user_id, pin_hash = p_credential_hash
        WHERE id = p_account_id AND hospital_id = p_hospital_id AND role IN ('doctor', 'receptionist', 'admin')
          AND deleted_at IS NULL AND disabled_at IS NULL AND (auth_user_id IS NULL OR auth_user_id = p_auth_user_id)
          AND NOT EXISTS (SELECT 1 FROM public.auth_factors WHERE portal = p_portal AND account_id = p_account_id)
        RETURNING credential_version INTO v_version;
    ELSIF p_portal = 'admin' AND p_hospital_id IS NULL THEN
        INSERT INTO public.platform_operators(id, auth_user_id, password_hash) VALUES (p_account_id, p_auth_user_id, p_credential_hash)
        ON CONFLICT (id) DO UPDATE SET password_hash = excluded.password_hash
            WHERE platform_operators.auth_user_id = p_auth_user_id AND platform_operators.disabled_at IS NULL
              AND (p_recovery OR NOT EXISTS (SELECT 1 FROM public.auth_factors WHERE portal = p_portal AND account_id = p_account_id))
        RETURNING epoch INTO v_version;
    END IF;
    IF v_version IS NULL THEN RETURN false; END IF;
    PERFORM public.invalidate_operator_sessions(p_account_id, p_portal, p_recovery);
    IF p_portal = 'hospital' THEN
        SELECT credential_version INTO v_version FROM public.staff_accounts WHERE id = p_account_id;
    ELSE
        SELECT epoch INTO v_version FROM public.platform_operators WHERE id = p_account_id;
    END IF;
    INSERT INTO public.auth_operator_invitations(token_hash, portal, account_id, account_version)
        VALUES (p_invitation_hash, p_portal, p_account_id, v_version)
        ON CONFLICT (portal, account_id) DO UPDATE SET token_hash = excluded.token_hash,
          account_version = excluded.account_version, expires_at = excluded.expires_at;
    INSERT INTO public.audit_logs(hospital_id, role, action, entity_type, entity_id, request_id)
    VALUES (p_hospital_id, 'system', CASE WHEN p_recovery THEN 'operator_recovery' ELSE 'operator_provisioned' END,
        'authentication', p_account_id, p_operator_reference);
    RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.lookup_reserved_principal(uuid, text),
    public.issue_operator_onboarding(uuid, text, uuid, uuid, text, text, uuid, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lookup_reserved_principal(uuid, text),
    public.issue_operator_onboarding(uuid, text, uuid, uuid, text, text, uuid, boolean) TO service_role;

CREATE FUNCTION public.cleanup_portal_auth_state()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_total integer;
BEGIN
    v_total := public.cleanup_expired_auth_sessions();
    WITH expired AS (DELETE FROM public.auth_patient_pending WHERE expires_at <= now() RETURNING auth_session_id)
    DELETE FROM auth.sessions s WHERE s.id IN (SELECT auth_session_id FROM expired)
        AND NOT EXISTS (SELECT 1 FROM public.app_sessions a WHERE a.auth_session_id = s.id);
    DELETE FROM public.auth_operator_invitations WHERE expires_at <= now();
    RETURN v_total;
END;
$$;
REVOKE ALL ON FUNCTION public.cleanup_portal_auth_state() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cleanup_portal_auth_state() TO service_role;
CREATE FUNCTION public.revoke_patient_portal_sessions(p_token_hash text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_user_id uuid;
BEGIN
    SELECT native.user_id INTO v_user_id FROM public.app_sessions s JOIN auth.sessions native ON native.id = s.auth_session_id
    WHERE s.token_hash = p_token_hash AND s.portal = 'patient' AND ocais_private.portal_session_identity(s) IS NOT NULL;
    IF v_user_id IS NULL THEN RETURN false; END IF;
    DELETE FROM auth.sessions WHERE user_id = v_user_id;
    RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.revoke_patient_portal_sessions(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.revoke_patient_portal_sessions(text) TO service_role;
