-- Supabase Auth supplies the signed subject and native session ID. The app
-- session stores the independent OCAIS authentication and expiry decision.
ALTER TABLE public.app_sessions
    ADD COLUMN auth_session_id uuid UNIQUE REFERENCES auth.sessions(id) ON DELETE CASCADE,
    ADD COLUMN last_active_at timestamptz NOT NULL DEFAULT now(),
    ADD COLUMN assurance text CHECK (assurance IN ('otp', 'mfa')),
    ADD COLUMN portal text CHECK (portal IN ('hospital', 'patient', 'admin', 'scan', 'display'));

ALTER TABLE public.staff_accounts ADD COLUMN auth_user_id uuid UNIQUE REFERENCES auth.users(id);

CREATE TABLE public.platform_operators (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    auth_user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id),
    password_hash text NOT NULL,
    epoch uuid NOT NULL DEFAULT gen_random_uuid(),
    disabled_at timestamptz
);
CREATE TABLE public.auth_factors (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    portal text NOT NULL CHECK (portal IN ('hospital', 'admin')),
    account_id uuid NOT NULL,
    encrypted_secret text NOT NULL,
    last_step bigint NOT NULL DEFAULT -1,
    UNIQUE (portal, account_id)
);
CREATE TABLE public.auth_challenges (
    token_hash text PRIMARY KEY CHECK (token_hash ~ '^[a-f0-9]{64}$'),
    portal text NOT NULL CHECK (portal IN ('hospital', 'admin')),
    account_id uuid NOT NULL,
    account_version uuid NOT NULL,
    purpose text NOT NULL CHECK (purpose IN ('verify_mfa', 'enroll_mfa', 'recover_mfa')),
    expires_at timestamptz NOT NULL DEFAULT now() + interval '5 minutes'
);
CREATE INDEX idx_auth_challenges_expiry ON public.auth_challenges(expires_at);

ALTER TABLE public.platform_operators ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auth_factors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auth_challenges ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.platform_operators, public.auth_factors, public.auth_challenges FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.platform_operators, public.auth_factors, public.auth_challenges TO service_role;

CREATE POLICY "Only the server can insert authentication audit events"
    ON public.audit_logs AS RESTRICTIVE FOR INSERT TO anon, authenticated
    WITH CHECK (entity_type <> 'authentication');
CREATE POLICY "Client cannot update authentication audit events"
    ON public.audit_logs AS RESTRICTIVE FOR UPDATE TO anon, authenticated
    USING (entity_type <> 'authentication') WITH CHECK (entity_type <> 'authentication');
CREATE POLICY "Client cannot delete authentication audit events"
    ON public.audit_logs AS RESTRICTIVE FOR DELETE TO anon, authenticated
    USING (entity_type <> 'authentication');

-- Called from RLS and from the session lookup. Build identity from current
-- records and the exact native session, excluding unsigned session metadata.
CREATE FUNCTION ocais_private.session_identity(p_session public.app_sessions)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_user_id uuid;
    v_user_email text;
    v_identity jsonb;
BEGIN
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

CREATE FUNCTION ocais_private.bound_identity()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT ocais_private.session_identity(s)
    FROM public.app_sessions s JOIN auth.sessions native ON native.id = s.auth_session_id
    WHERE native.user_id = auth.uid()
      AND native.id = CASE WHEN length(auth.jwt()->>'session_id') = 36
           AND auth.jwt()->>'session_id' ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
           THEN (auth.jwt()->>'session_id')::uuid END
      AND auth.jwt()->>'role' = 'authenticated'
      AND auth.jwt()->>'aud' = 'authenticated'
$$;
REVOKE ALL ON FUNCTION ocais_private.session_identity(public.app_sessions), ocais_private.bound_identity()
    FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.current_user_hospital_id()
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT (ocais_private.bound_identity()->>'hospitalId')::uuid
$$;
CREATE OR REPLACE FUNCTION public.current_user_staff_id()
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT (ocais_private.bound_identity()->>'staffId')::uuid
$$;
CREATE OR REPLACE FUNCTION public.current_user_subject_id()
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT (ocais_private.bound_identity()->>'authUserId')::uuid
$$;
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT ocais_private.bound_identity()->>'role'
$$;

CREATE FUNCTION public.finish_operator_login(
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
    v_expires timestamptz := now() + interval '8 hours';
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
                     v_epoch, now(), p_auth_session_id, now(), 'mfa', p_portal)::public.app_sessions;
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

CREATE FUNCTION public.open_patient_session(
    p_auth_session_id uuid, p_auth_user_id uuid, p_token_hash text, p_remember boolean
)
RETURNS timestamptz LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_session public.app_sessions;
    v_expires timestamptz := now() + CASE WHEN p_remember THEN interval '30 days' ELSE interval '8 hours' END;
BEGIN
    IF p_token_hash IS NULL OR p_token_hash !~ '^[a-f0-9]{64}$' OR NOT EXISTS (
        SELECT 1 FROM auth.sessions s
        WHERE s.id = p_auth_session_id AND s.user_id = p_auth_user_id
          AND EXISTS (SELECT 1 FROM auth.mfa_amr_claims amr WHERE amr.session_id = s.id AND amr.authentication_method = 'otp' AND amr.created_at > now() - interval '5 minutes')
    ) THEN
        RETURN NULL;
    END IF;
    v_session := ROW(p_token_hash, '{}'::jsonb, v_expires, NULL, NULL, NULL, now(), p_auth_session_id,
                     now(), 'otp', 'patient')::public.app_sessions;
    v_session.identity := ocais_private.session_identity(v_session);
    IF v_session.identity IS NULL THEN
        RETURN NULL;
    END IF;
    -- Reject refresh or repeat bootstrap attempts on the same native session.
    INSERT INTO public.app_sessions SELECT (v_session).* ON CONFLICT (auth_session_id) DO NOTHING;
    IF NOT FOUND THEN
        RETURN NULL;
    END IF;
    RETURN v_expires;
END;
$$;

CREATE FUNCTION public.touch_auth_session(p_token_hash text, p_portal text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_session public.app_sessions;
    v_identity jsonb;
BEGIN
    SELECT * INTO v_session FROM public.app_sessions s
    WHERE s.token_hash = p_token_hash AND s.portal = p_portal FOR UPDATE;
    IF NOT FOUND THEN RETURN NULL; END IF;
    v_identity := ocais_private.session_identity(v_session);
    IF v_identity IS NULL THEN RETURN NULL; END IF;
    UPDATE public.app_sessions SET last_active_at = now() WHERE token_hash = p_token_hash;
    RETURN jsonb_build_object('identity', v_identity, 'portal', v_session.portal,
        'authenticatedAt', extract(epoch FROM v_session.created_at) * 1000,
        'expiresAt', extract(epoch FROM v_session.expires_at) * 1000);
END;
$$;

CREATE FUNCTION public.revoke_auth_session(p_token_hash text, p_portal text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_native_id uuid;
BEGIN
    -- Revoke the provider session too, preventing a logged-out patient from re-binding it.
    DELETE FROM public.app_sessions WHERE token_hash = p_token_hash AND portal = p_portal
        RETURNING auth_session_id INTO v_native_id;
    IF v_native_id IS NULL THEN RETURN false; END IF;
    DELETE FROM auth.sessions WHERE id = v_native_id;
    RETURN true;
END;
$$;

CREATE FUNCTION public.cleanup_expired_auth_sessions()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_count integer;
BEGIN
    WITH expired AS (
        DELETE FROM public.app_sessions
        WHERE expires_at <= now()
           OR (portal = 'hospital' AND last_active_at + interval '15 minutes' <= now())
           OR (portal = 'admin' AND last_active_at + interval '5 minutes' <= now())
        RETURNING auth_session_id
    )
    DELETE FROM auth.sessions WHERE id IN (SELECT auth_session_id FROM expired);
    GET DIAGNOSTICS v_count = ROW_COUNT;
    DELETE FROM public.auth_challenges WHERE expires_at <= now();
    RETURN v_count;
END;
$$;

CREATE OR REPLACE FUNCTION public.deactivate_staff(p_staff_id uuid)
RETURNS boolean LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
    UPDATE public.staff_accounts SET disabled_at = now(), updated_at = now()
    WHERE id = p_staff_id AND deleted_at IS NULL;
    DELETE FROM public.app_sessions WHERE staff_id = p_staff_id;
    DELETE FROM public.auth_challenges WHERE portal = 'hospital' AND account_id = p_staff_id;
    RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.finish_operator_login(text, uuid, bigint, uuid, text, text),
    public.open_patient_session(uuid, uuid, text, boolean), public.touch_auth_session(text, text),
    public.revoke_auth_session(text, text), public.cleanup_expired_auth_sessions() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finish_operator_login(text, uuid, bigint, uuid, text, text),
    public.open_patient_session(uuid, uuid, text, boolean), public.touch_auth_session(text, text),
    public.revoke_auth_session(text, text), public.cleanup_expired_auth_sessions() TO service_role;
CREATE FUNCTION ocais_private.rotate_account_version()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
    IF TG_TABLE_NAME = 'staff_accounts' THEN
        IF ROW(NEW.pin_hash, NEW.disabled_at, NEW.deleted_at, NEW.role, NEW.hospital_id, NEW.doctor_id, NEW.auth_user_id)
           IS DISTINCT FROM ROW(OLD.pin_hash, OLD.disabled_at, OLD.deleted_at, OLD.role, OLD.hospital_id, OLD.doctor_id, OLD.auth_user_id) THEN
            NEW.credential_version := gen_random_uuid();
        END IF;
    ELSIF ROW(NEW.password_hash, NEW.disabled_at, NEW.auth_user_id)
        IS DISTINCT FROM ROW(OLD.password_hash, OLD.disabled_at, OLD.auth_user_id) THEN
        NEW.epoch := gen_random_uuid();
    END IF;
    RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION ocais_private.rotate_account_version() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER phase5_rotate_staff_version BEFORE UPDATE ON public.staff_accounts
FOR EACH ROW EXECUTE FUNCTION ocais_private.rotate_account_version();
CREATE TRIGGER phase5_rotate_operator_epoch BEFORE UPDATE ON public.platform_operators
FOR EACH ROW EXECUTE FUNCTION ocais_private.rotate_account_version();

CREATE FUNCTION public.invalidate_operator_sessions(p_account_id uuid, p_portal text, p_reset_mfa boolean DEFAULT false)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_auth_user uuid;
BEGIN
    IF p_portal = 'hospital' THEN
        UPDATE public.staff_accounts SET credential_version = gen_random_uuid() WHERE id = p_account_id
            RETURNING auth_user_id INTO v_auth_user;
    ELSIF p_portal = 'admin' THEN
        UPDATE public.platform_operators SET epoch = gen_random_uuid() WHERE id = p_account_id
            RETURNING auth_user_id INTO v_auth_user;
    ELSE
        RETURN false;
    END IF;
    IF NOT FOUND THEN RETURN false; END IF;
    DELETE FROM public.auth_challenges WHERE portal = p_portal AND account_id = p_account_id;
    IF p_reset_mfa THEN
        DELETE FROM public.auth_factors WHERE portal = p_portal AND account_id = p_account_id;
    END IF;
    DELETE FROM auth.sessions WHERE user_id = v_auth_user;
    RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.invalidate_operator_sessions(uuid, text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.invalidate_operator_sessions(uuid, text, boolean) TO service_role;
