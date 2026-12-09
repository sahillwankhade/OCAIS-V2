CREATE OR REPLACE FUNCTION public.allow_auth_attempt(
    p_bucket TEXT,
    p_max_attempts INT DEFAULT 5,
    p_window_seconds INT DEFAULT 60
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_attempts INT;
BEGIN
    DELETE FROM public.auth_attempts WHERE expires_at <= now();

    INSERT INTO public.auth_attempts AS attempts (bucket, attempts, expires_at)
    VALUES (p_bucket, 1, now() + make_interval(secs => p_window_seconds))
    ON CONFLICT (bucket) DO UPDATE SET
        attempts = CASE
            WHEN attempts.expires_at <= now() THEN 1
            ELSE least(attempts.attempts + 1, p_max_attempts + 1)
        END,
        expires_at = CASE
            WHEN attempts.expires_at <= now() THEN now() + make_interval(secs => p_window_seconds)
            ELSE attempts.expires_at
        END
    RETURNING attempts.attempts INTO v_attempts;

    RETURN v_attempts <= p_max_attempts;
END;
$$;

CREATE OR REPLACE FUNCTION public.cleanup_expired_auth_attempts()
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_deleted INT;
BEGIN
    DELETE FROM public.auth_attempts WHERE expires_at <= now();
    GET DIAGNOSTICS v_deleted = ROW_COUNT;
    RETURN v_deleted;
END;
$$;

-- These RPCs are called by the server. Public identity helpers used by RLS
-- retain their existing permissions.
REVOKE EXECUTE ON FUNCTION
    public.allow_auth_attempt(TEXT, INTEGER, INTEGER),
    public.cleanup_expired_auth_attempts(),
    public.validate_staff_session(UUID),
    public.get_session_identity(TEXT),
    public.get_current_session_hospital_id(),
    public.get_current_session_staff_id(),
    public.get_current_session_role(),
    public.generate_qr_payload(UUID, TEXT),
    public.verify_qr_payload(TEXT),
    public.validate_qr_signing_key(),
    public.claim_walk_in(UUID, UUID, TEXT, INTEGER, public.gender_type, TEXT, TEXT),
    public.register_hospital(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT[]),
    public.transition_appointment_state(UUID, public.appointment_state, public.appointment_state, TEXT),
    public.deactivate_staff(UUID)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
    public.allow_auth_attempt(TEXT, INTEGER, INTEGER),
    public.cleanup_expired_auth_attempts(),
    public.validate_qr_signing_key()
TO service_role;

-- The private helper is required by the authenticated patient policy.
REVOKE EXECUTE ON FUNCTION ocais_private.staff_has_hospital_appointment(UUID) FROM PUBLIC, anon;
