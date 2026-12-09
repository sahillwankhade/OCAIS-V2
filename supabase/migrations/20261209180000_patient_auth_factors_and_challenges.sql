-- Retain the shared factor/challenge tables and operator constraints. For
-- patients, only confirmed factors have a row; each factor ID is a new version.
ALTER TABLE public.auth_factors
    ADD COLUMN patient_id uuid REFERENCES public.patients(id) ON DELETE CASCADE,
    ALTER COLUMN account_id DROP NOT NULL,
    DROP CONSTRAINT auth_factors_portal_check,
    ADD CONSTRAINT auth_factors_owner_check CHECK (
        (portal = 'patient' AND account_id IS NULL AND patient_id IS NOT NULL)
        OR (portal IN ('hospital', 'admin') AND account_id IS NOT NULL AND patient_id IS NULL)
    );
CREATE UNIQUE INDEX uq_auth_factors_patient ON public.auth_factors(patient_id) WHERE portal = 'patient';

ALTER TABLE public.auth_challenges
    ADD COLUMN patient_id uuid REFERENCES public.patients(id) ON DELETE CASCADE,
    ADD COLUMN auth_session_id uuid REFERENCES auth.sessions(id) ON DELETE CASCADE,
    ALTER COLUMN account_id DROP NOT NULL,
    ALTER COLUMN account_version DROP NOT NULL,
    DROP CONSTRAINT auth_challenges_portal_check,
    DROP CONSTRAINT auth_challenges_purpose_check,
    ADD CONSTRAINT auth_challenges_owner_check CHECK (
        (portal = 'patient' AND account_id IS NULL AND account_version IS NULL
         AND patient_id IS NOT NULL AND auth_session_id IS NOT NULL AND factor_id IS NOT NULL
         AND purpose IN ('enroll_patient_mfa', 'verify_patient_mfa'))
        OR (portal IN ('hospital', 'admin') AND account_id IS NOT NULL AND account_version IS NOT NULL
            AND patient_id IS NULL AND auth_session_id IS NULL AND purpose IN ('verify_mfa', 'enroll_mfa', 'recover_mfa'))
    );
CREATE UNIQUE INDEX uq_patient_enrollment_challenge ON public.auth_challenges(patient_id)
    WHERE purpose = 'enroll_patient_mfa';

CREATE TABLE ocais_private.patient_session_factors (
    auth_session_id uuid PRIMARY KEY REFERENCES auth.sessions(id) ON DELETE CASCADE,
    factor_id uuid NOT NULL REFERENCES public.auth_factors(id) ON DELETE CASCADE
);
ALTER TABLE ocais_private.patient_session_factors ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ocais_private.patient_session_factors FROM PUBLIC, anon, authenticated;

-- RLS still validates the Supabase-issued subject and exact native session.
-- Never project application TOTP as native Supabase AAL2.
CREATE OR REPLACE FUNCTION ocais_private.portal_session_identity(p_session public.app_sessions)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_identity jsonb := ocais_private.session_identity(p_session);
BEGIN
    IF v_identity IS NULL OR p_session.portal <> 'patient' THEN RETURN v_identity; END IF;
    IF NOT ocais_private.patient_assurance(p_session.auth_session_id, (v_identity->>'authUserId')::uuid, false)
       OR NOT EXISTS (
           SELECT 1 FROM public.patients p JOIN auth.users u ON u.id = p.user_id
           WHERE p.id = (v_identity->>'patientId')::uuid AND ocais_private.canonical_auth_phone(p.phone) = '+' || ltrim(u.phone, '+')
       )
       OR EXISTS (
           SELECT 1 FROM public.auth_factors f
           WHERE f.portal = 'patient' AND f.patient_id = (v_identity->>'patientId')::uuid
             AND (p_session.assurance IS DISTINCT FROM 'mfa' OR NOT EXISTS (
                 SELECT 1 FROM ocais_private.patient_session_factors m
                 WHERE m.auth_session_id = p_session.auth_session_id AND m.factor_id = f.id
             ))
       ) THEN RETURN NULL; END IF;
    RETURN v_identity;
END;
$$;

-- Serialize factor changes and login verification on the patient record.
CREATE FUNCTION ocais_private.lock_patient_factor_session(p_session_hash text)
RETURNS public.app_sessions LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_session public.app_sessions;
    v_patient uuid;
BEGIN
    SELECT (s.identity->>'patientId')::uuid INTO v_patient
    FROM public.app_sessions s WHERE s.token_hash = p_session_hash AND s.portal = 'patient';
    PERFORM 1 FROM public.patients WHERE id = v_patient AND deleted_at IS NULL FOR UPDATE;
    IF NOT FOUND THEN RETURN NULL; END IF;
    SELECT * INTO v_session FROM public.app_sessions s
    WHERE s.token_hash = p_session_hash AND s.portal = 'patient'
      AND s.created_at > now() - interval '5 minutes'
      AND ocais_private.portal_session_identity(s) IS NOT NULL
      AND ocais_private.patient_assurance(s.auth_session_id, (s.identity->>'authUserId')::uuid, true);
    RETURN v_session;
END;
$$;
REVOKE ALL ON FUNCTION ocais_private.lock_patient_factor_session(text) FROM PUBLIC, anon, authenticated;

-- The server creates an AES-256-GCM envelope before writing the challenge.
CREATE FUNCTION public.enroll_patient_auth_factor(p_session_hash text, p_factor_id uuid, p_encrypted_factor text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_session public.app_sessions := ocais_private.lock_patient_factor_session(p_session_hash);
    v_patient uuid := (v_session.identity->>'patientId')::uuid;
BEGIN
    IF v_patient IS NULL OR p_factor_id IS NULL OR p_encrypted_factor IS NULL
       OR p_encrypted_factor !~ '^v1\.[A-Za-z0-9_-]{1,32}\.[a-f0-9]{24}\.[a-f0-9]{40}\.[a-f0-9]{32}$'
       OR EXISTS (SELECT 1 FROM public.auth_factors WHERE portal = 'patient' AND patient_id = v_patient)
       THEN RETURN false; END IF;
    DELETE FROM public.auth_challenges WHERE patient_id = v_patient AND purpose = 'enroll_patient_mfa';
    INSERT INTO public.auth_challenges(token_hash, portal, patient_id, auth_session_id, purpose, factor_id, encrypted_factor)
    VALUES (encode(extensions.digest(p_factor_id::text, 'sha256'), 'hex'), 'patient', v_patient,
        v_session.auth_session_id, 'enroll_patient_mfa', p_factor_id, p_encrypted_factor);
    RETURN true;
END;
$$;

CREATE FUNCTION public.verify_patient_totp_and_consume(p_session_hash text, p_factor_id uuid, p_step bigint)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_session public.app_sessions := ocais_private.lock_patient_factor_session(p_session_hash);
    v_patient uuid := (v_session.identity->>'patientId')::uuid;
    v_challenge public.auth_challenges;
BEGIN
    IF v_patient IS NULL OR p_step IS NULL
       OR EXISTS (SELECT 1 FROM public.auth_factors WHERE portal = 'patient' AND patient_id = v_patient)
       THEN RETURN false; END IF;
    DELETE FROM public.auth_challenges
    WHERE patient_id = v_patient AND auth_session_id = v_session.auth_session_id
      AND purpose = 'enroll_patient_mfa' AND factor_id = p_factor_id AND expires_at > now()
    RETURNING * INTO v_challenge;
    IF NOT FOUND THEN RETURN false; END IF;
    INSERT INTO public.auth_factors(id, portal, patient_id, encrypted_secret, last_step)
    VALUES (p_factor_id, 'patient', v_patient, v_challenge.encrypted_factor, p_step);
    INSERT INTO ocais_private.patient_session_factors VALUES (v_session.auth_session_id, p_factor_id);
    UPDATE public.app_sessions SET assurance = 'mfa' WHERE token_hash = p_session_hash;
    IF NOT FOUND THEN RAISE EXCEPTION 'Patient session closed during enrollment'; END IF;
    DELETE FROM auth.sessions WHERE user_id = (v_session.identity->>'authUserId')::uuid
      AND id <> v_session.auth_session_id;
    RETURN true;
END;
$$;

-- The existing opaque pending-login token identifies a challenge for this
-- native session and factor version. It is never promoted to an app cookie.
CREATE FUNCTION public.create_patient_mfa_challenge(p_pending_hash text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_pending public.auth_patient_pending;
    v_patient uuid;
    v_factor uuid;
BEGIN
    SELECT * INTO v_pending FROM public.auth_patient_pending
    WHERE token_hash = p_pending_hash AND expires_at > now() AND operation IS NULL;
    IF NOT FOUND OR NOT ocais_private.patient_assurance(v_pending.auth_session_id, v_pending.auth_user_id, true)
       THEN RETURN NULL; END IF;
    SELECT id INTO v_patient FROM public.patients
    WHERE user_id = v_pending.auth_user_id AND deleted_at IS NULL FOR UPDATE;
    SELECT id INTO v_factor FROM public.auth_factors WHERE portal = 'patient' AND patient_id = v_patient;
    IF v_factor IS NULL THEN RETURN false; END IF;
    INSERT INTO public.auth_challenges(token_hash, portal, patient_id, auth_session_id, purpose, factor_id, expires_at)
    VALUES (p_pending_hash, 'patient', v_patient, v_pending.auth_session_id, 'verify_patient_mfa', v_factor, v_pending.expires_at)
    ON CONFLICT (token_hash) DO NOTHING;
    RETURN EXISTS (
        SELECT 1 FROM public.auth_challenges WHERE token_hash = p_pending_hash AND patient_id = v_patient
          AND auth_session_id = v_pending.auth_session_id AND purpose = 'verify_patient_mfa'
          AND factor_id = v_factor AND expires_at > now()
    );
END;
$$;

CREATE FUNCTION public.consume_patient_mfa_challenge(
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
        NULL, NULL, NULL, now(), v_pending.auth_session_id, now(), 'mfa', 'patient')::public.app_sessions;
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

CREATE FUNCTION public.revoke_patient_auth_factor(p_session_hash text, p_factor_id uuid, p_step bigint)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_session public.app_sessions := ocais_private.lock_patient_factor_session(p_session_hash);
    v_patient uuid := (v_session.identity->>'patientId')::uuid;
BEGIN
    IF v_patient IS NULL OR v_session.assurance IS DISTINCT FROM 'mfa' THEN RETURN false; END IF;
    DELETE FROM public.auth_factors
    WHERE portal = 'patient' AND patient_id = v_patient AND id = p_factor_id AND last_step < p_step;
    IF NOT FOUND THEN RETURN false; END IF;
    DELETE FROM public.auth_challenges WHERE patient_id = v_patient;
    DELETE FROM auth.sessions WHERE user_id = (v_session.identity->>'authUserId')::uuid;
    RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION
    public.enroll_patient_auth_factor(text, uuid, text),
    public.verify_patient_totp_and_consume(text, uuid, bigint),
    public.create_patient_mfa_challenge(text),
    public.consume_patient_mfa_challenge(text, uuid, bigint, text, text, timestamptz),
    public.revoke_patient_auth_factor(text, uuid, bigint)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION
    public.enroll_patient_auth_factor(text, uuid, text),
    public.verify_patient_totp_and_consume(text, uuid, bigint),
    public.create_patient_mfa_challenge(text),
    public.consume_patient_mfa_challenge(text, uuid, bigint, text, text, timestamptz),
    public.revoke_patient_auth_factor(text, uuid, bigint)
    TO service_role;
