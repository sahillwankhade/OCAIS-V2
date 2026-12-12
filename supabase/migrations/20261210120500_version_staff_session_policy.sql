-- Existing staff rows keep the prior idle behavior; only successful new
-- Hospital PIN + MFA logins select the reviewed policy. Switch copies the row.
ALTER TABLE public.app_sessions ADD COLUMN staff_policy_version smallint NOT NULL DEFAULT 1
    CHECK (staff_policy_version IN (1, 2) AND (staff_policy_version = 1 OR portal = 'hospital'));

CREATE FUNCTION ocais_private.staff_clock_valid(p_session public.app_sessions, p_time timestamptz)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
    SELECT p_session.expires_at > p_time
       AND p_session.created_at + CASE p_session.staff_policy_version
            WHEN 2 THEN interval '16 hours' ELSE interval '8 hours' END > p_time
       AND p_session.last_active_at + CASE p_session.staff_policy_version
            WHEN 2 THEN interval '120 minutes' ELSE interval '15 minutes' END > p_time
$$;
REVOKE ALL ON FUNCTION ocais_private.staff_clock_valid(public.app_sessions, timestamptz)
FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION ocais_private.scoped_staff_identity(p_session public.app_sessions)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_identity jsonb;
BEGIN
    IF p_session.assurance IS DISTINCT FROM 'mfa'
       OR NOT ocais_private.staff_clock_valid(p_session, now()) THEN RETURN NULL; END IF;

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
       AND ocais_private.staff_clock_valid(p_session, now()) THEN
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

CREATE OR REPLACE FUNCTION public.finish_operator_login(
    p_challenge_hash text, p_factor_id uuid, p_step bigint, p_auth_session_id uuid,
    p_token_hash text, p_portal text
)
RETURNS timestamptz LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_challenge public.auth_challenges;
    v_user uuid;
    v_version uuid;
    v_staff uuid;
    v_epoch text;
    v_expires timestamptz := now() + CASE p_portal WHEN 'hospital' THEN interval '16 hours' ELSE interval '8 hours' END;
    v_session public.app_sessions;
BEGIN
    SELECT * INTO v_challenge FROM public.auth_challenges c
    WHERE c.token_hash = p_challenge_hash AND c.portal = p_portal
      AND c.purpose = 'verify_mfa' AND c.expires_at > now();
    IF NOT FOUND OR p_token_hash IS NULL OR p_token_hash !~ '^[a-f0-9]{64}$'
       OR p_step IS NULL OR abs(p_step::numeric - floor(extract(epoch FROM now()) / 30)) > 1 THEN
        RETURN NULL;
    END IF;

    IF p_portal = 'hospital' THEN
        SELECT a.auth_user_id, a.credential_version, a.id INTO v_user, v_version, v_staff
        FROM public.staff_accounts a
        WHERE a.id = v_challenge.account_id AND a.disabled_at IS NULL AND a.deleted_at IS NULL FOR UPDATE;
    ELSIF p_portal = 'admin' THEN
        SELECT o.auth_user_id, o.epoch, o.epoch::text INTO v_user, v_version, v_epoch
        FROM public.platform_operators o
        WHERE o.id = v_challenge.account_id AND o.disabled_at IS NULL FOR UPDATE;
    END IF;
    IF v_user IS NULL OR v_version IS DISTINCT FROM v_challenge.account_version
       OR NOT EXISTS (SELECT 1 FROM auth.sessions WHERE id = p_auth_session_id AND user_id = v_user)
       OR EXISTS (SELECT 1 FROM public.app_sessions WHERE auth_session_id = p_auth_session_id) THEN
        RETURN NULL;
    END IF;

    v_session := ROW(p_token_hash, '{}'::jsonb, v_expires, v_staff,
                     CASE WHEN v_staff IS NOT NULL THEN v_version END,
                     v_epoch, now(), p_auth_session_id, now(), 'mfa', p_portal, CASE p_portal WHEN 'hospital' THEN 2 ELSE 1 END)::public.app_sessions;
    v_session.identity := ocais_private.session_identity(v_session);
    IF v_session.identity IS NULL THEN
        RETURN NULL;
    END IF;
    -- Account lock precedes challenge consumption and replay protection.
    DELETE FROM public.auth_challenges WHERE token_hash = p_challenge_hash AND expires_at > clock_timestamp();
    IF NOT FOUND THEN RETURN NULL; END IF;
    UPDATE public.auth_factors SET last_step = p_step
    WHERE id = p_factor_id AND portal = p_portal AND account_id = v_challenge.account_id AND last_step < p_step;
    IF NOT FOUND THEN
        RETURN NULL;
    END IF;

    INSERT INTO public.app_sessions SELECT (v_session).*;
    RETURN v_expires;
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
                     now(), 'otp', 'patient', 1)::public.app_sessions;
    v_session.identity := ocais_private.portal_session_identity(v_session);
    IF v_session.identity IS NULL THEN RETURN NULL; END IF;
    INSERT INTO public.app_sessions SELECT (v_session).* ON CONFLICT (auth_session_id) DO NOTHING;
    IF NOT FOUND THEN RETURN NULL; END IF;
    RETURN v_expires;
END;
$$;

CREATE OR REPLACE FUNCTION public.consume_patient_mfa_challenge(
    p_pending_hash text, p_factor_id uuid, p_step bigint, p_session_hash text, p_encrypted_state text, p_access_expires timestamptz
)
RETURNS timestamptz LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_pending public.auth_patient_pending;
    v_patient uuid;
    v_session public.app_sessions;
BEGIN
    SELECT * INTO v_pending FROM public.auth_patient_pending WHERE token_hash = p_pending_hash;
    IF NOT FOUND THEN RETURN NULL; END IF;
    SELECT id INTO v_patient FROM public.patients
    WHERE user_id = v_pending.auth_user_id AND deleted_at IS NULL FOR UPDATE;
    IF NOT FOUND THEN RETURN NULL; END IF;
    SELECT * INTO v_pending FROM public.auth_patient_pending
    WHERE token_hash = p_pending_hash AND expires_at > now() AND operation IS NULL FOR UPDATE;
    IF NOT FOUND OR NOT ocais_private.patient_assurance(v_pending.auth_session_id, v_pending.auth_user_id, true)
       OR p_session_hash IS NULL OR p_session_hash !~ '^[a-f0-9]{64}$' OR p_step IS NULL
       OR NOT EXISTS (
           SELECT 1 FROM public.auth_challenges WHERE token_hash = p_pending_hash AND patient_id = v_patient
             AND auth_session_id = v_pending.auth_session_id AND purpose = 'verify_patient_mfa'
             AND factor_id = p_factor_id AND expires_at > now()
       ) THEN RETURN NULL; END IF;
    UPDATE public.auth_factors SET last_step = p_step
    WHERE portal = 'patient' AND patient_id = v_patient AND id = p_factor_id AND last_step < p_step;
    IF NOT FOUND THEN RETURN NULL; END IF;

    INSERT INTO ocais_private.patient_session_factors VALUES (v_pending.auth_session_id, p_factor_id);
    v_session := ROW(p_session_hash, '{}'::jsonb,
        now() + CASE WHEN v_pending.remember THEN interval '30 days' ELSE interval '8 hours' END,
        NULL, NULL, NULL, now(), v_pending.auth_session_id, now(), 'mfa', 'patient', 1)::public.app_sessions;
    v_session.identity := ocais_private.portal_session_identity(v_session);
    IF v_session.identity IS NULL THEN RAISE EXCEPTION 'Patient session could not be opened'; END IF;
    INSERT INTO public.app_sessions SELECT (v_session).*;
    INSERT INTO public.auth_provider_state(token_hash, auth_session_id, encrypted_state, access_expires_at)
    VALUES (p_session_hash, v_pending.auth_session_id, p_encrypted_state, p_access_expires);
    DELETE FROM public.auth_challenges WHERE token_hash = p_pending_hash;
    DELETE FROM public.auth_patient_pending WHERE token_hash = p_pending_hash;
    RETURN v_session.expires_at;
END;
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
    -- Hospital reads, reconnects and provider refresh never renew the idle deadline.
    IF p_portal <> 'hospital' THEN
        UPDATE public.app_sessions SET last_active_at = greatest(last_active_at, now()) WHERE token_hash = p_token_hash;
    END IF;
    RETURN jsonb_build_object('identity', v_identity, 'portal', v_session.portal,
        'authenticatedAt', extract(epoch FROM v_session.created_at) * 1000,
        'expiresAt', extract(epoch FROM v_session.expires_at) * 1000);
END;
$$;

CREATE OR REPLACE FUNCTION public.cleanup_expired_auth_sessions()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_count integer;
BEGIN
    WITH expired AS (
        DELETE FROM public.app_sessions
        WHERE expires_at <= now()
           OR (portal = 'hospital' AND NOT ocais_private.staff_clock_valid(app_sessions, now()))
           OR (portal = 'admin' AND last_active_at + interval '5 minutes' <= now())
        RETURNING auth_session_id
    )
    DELETE FROM auth.sessions WHERE id IN (SELECT auth_session_id FROM expired);
    GET DIAGNOSTICS v_count = ROW_COUNT;
    DELETE FROM public.auth_challenges WHERE expires_at <= now();
    RETURN v_count;
END;
$$;

CREATE FUNCTION public.record_staff_activity(p_token_hash text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE current_session public.app_sessions;
BEGIN
    SELECT * INTO current_session FROM public.app_sessions
    WHERE token_hash = p_token_hash AND portal = 'hospital' FOR UPDATE;
    IF NOT FOUND OR NOT ocais_private.staff_clock_valid(current_session, clock_timestamp())
       OR ocais_private.portal_session_identity(current_session) IS NULL THEN
        RETURN false;
    END IF;
    UPDATE public.app_sessions SET last_active_at = greatest(last_active_at, clock_timestamp())
    WHERE token_hash = p_token_hash;
    RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.record_staff_activity(text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.record_staff_activity(text) TO service_role;
